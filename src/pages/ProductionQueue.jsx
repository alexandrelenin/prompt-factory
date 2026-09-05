/**
 * ProductionQueue — the Phase 3 canary (DATA-05).
 *
 * Five D-09 behaviors locked here as the smoke checklist applied to every
 * subsequent page refactor (Phase 3 plans 03-03..03-06):
 *
 *   1. Async fetch + loading state — <LoadingState> visible until
 *      generated_prompts arrives.
 *   2. Recoverable error state — <ErrorState onRetry={refetchPrompts} />
 *      renders on network failure; retry recovers cleanly.
 *   3. Parallel auxiliary fetches — personas/pages/scenarios load via their
 *      own useCollection hooks WITHOUT blocking the primary list render
 *      (auxiliary errors are non-fatal; lookups degrade to ID display).
 *   4. Optimistic advanceStatus with rollback — UI flips immediately, awaits
 *      updateItem, refetch() on success, rollback + inline error on failure.
 *   5. ErrorBoundary catch — an intentional `throw new Error('canary')` is
 *      caught by the global ErrorBoundary inside <Layout>, preserving the
 *      sidebar.
 *
 * Phase 18 additions:
 *   - usePaginatedCollection (PROD-07): server-side pagination with "Carregar mais"
 *   - filterDate via useSearchParams (PROD-08): Calendar→Queue navigation
 *   - Realtime indicator ⚡/🔴 with polling fallback (PROD-06)
 *   - "Copiar N" button per day group (PROD-01/PROD-02/PROD-03)
 *   - Modal confirmation for "Marcar tudo postado" (PROD-05)
 *   - FIX-10: date formatted in viewPrompt modal
 *
 * 05/09/2026 — intervalo de datas:
 *   - o filtro de data virou De/até (?date= + ?dateEnd=); uma ponta só = um dia,
 *     que é o contrato antigo do link Calendário → Fila.
 *   - os exports passaram a buscar o conjunto INTEIRO do filtro no servidor:
 *     saindo de `filtered` (janela de 50) um intervalo de vários dias sairia
 *     cortado sem avisar.
 */
import { useState, useMemo, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { usePaginatedCollection } from '../lib/usePaginatedCollection'
import { useRealtimeCollection } from '../lib/realtime'
import pb from '../lib/pb'
import { mapPbError } from '../lib/pbError'
import { pbDateOnly, dateRangeBounds } from '../lib/dates'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { copyToClipboard, exportAsMarkdown, exportAsJson, renderTemplate, parsePromptBlocks, buildPersonaField, buildVideosJson } from '../lib/exportUtils'
import useExportTemplates from '../lib/useExportTemplates'
import {
  CheckCircle, Copy, Download, Eye, X,
  ArrowRight, Filter, Clipboard, Send, Video, FileText, ListChecks, Zap, WifiOff, XCircle
} from 'lucide-react'

const STATUS_FLOW = [
  { key: 'generated', label: 'Gerado', icon: Clipboard, color: 'text-gray-400', bg: 'bg-gray-500/10' },
  { key: 'video_ready', label: 'Vídeo Pronto', icon: Video, color: 'text-brand-yellow', bg: 'bg-brand-yellow/10' },
  { key: 'posted', label: 'Postado', icon: Send, color: 'text-brand-green', bg: 'bg-brand-green/10' },
]

/**
 * getReviewerIcon — compact reviewer badge for the tight Queue row (D-07).
 * Returns { icon, color, title } or null (no badge) for not-yet-reviewed items.
 * Does NOT extend STATUS_FLOW — reviewer state is orthogonal to production status.
 *
 * Discriminator: reviewer_reason emptiness (robust against PB zero-values).
 * Pre-existing records have reviewer_score=0 and reviewer_pass=false as zero-values,
 * so null checks on those fields are unreliable. reviewer_reason is always non-empty
 * after any review run (LLM reason or "palavra proibida: X").
 */
function getReviewerIcon(p) {
  if (!p.reviewer_reason) {
    // Not yet reviewed — no badge (don't pollute the tight Queue layout)
    return null
  }
  if (p.reviewer_pass === false && /^palavra proibida/i.test(p.reviewer_reason)) {
    // Palavra proibida — deterministic rejection (no score display)
    return { icon: XCircle, color: 'text-brand-red', title: p.reviewer_reason }
  }
  if (p.reviewer_pass) {
    return { icon: CheckCircle, color: 'text-brand-green', title: `Aprovado (${p.reviewer_score}/10)` }
  }
  return { icon: XCircle, color: 'text-brand-red', title: `${p.reviewer_reason} (${p.reviewer_score}/10)` }
}

// Instrução fixa no topo do "Export dia" — direciona o agente Veo3 a gerar e renomear os vídeos.
// O rename usa o CÓDIGO ÚNICO da cena (linha "código:" de cada prompt) como prefixo do nome do MP4;
// é esse código que o yesbot casa com o manifest (join), independente de ordem/título/horário.
const EXPORT_INSTRUCTION = "Aja como meu assistente de produção de vídeos. Vou te enviar uma lista de prompts. Para cada um: 1) Gere um vídeo usando o modelo Veo 3.1 - fast, na proporção 9:16 e duração de 8 segundos. 2) Renomeie o arquivo no grid usando o código único indicado na linha 'código:' de cada prompt como prefixo, no formato '[código único] - [4 primeiras palavras da fala]'. Processe todos os itens da lista em paralelo. Aqui estão os prompts:"

// Marcador de separação de página no export (20 traços).
const PAGE_MARKER_PREFIX = '-'.repeat(20)

// Module-scope monotonic counter for the date-options fetch requestKey
// (same uniqueness pattern as useCollection/usePaginatedCollection).
let __dateOptionsSeq = 0

/**
 * Transforma um `final_prompt` para o formato compacto do export Veo3:
 *  - remove a seção de legenda (marcador atual e o legado)
 *  - troca a primeira linha de cabeçalho ('# …') por '# Prompt {seq}'
 *  - remove as linhas '**persona_id:**' e '**tipo:**'
 *  - remove linhas em branco e separadores '---' internos
 *  - mantém persona, cenario, idioma, fala (+linha da fala), technical_specifications, negative_rules
 * Função pura — não depende do estado do componente.
 */
function formatPromptForExport(finalPrompt, seq, slot) {
  let text = finalPrompt || ''
  for (const marker of ['**📱 LEGENDA PARA O REELS:**', '**legenda_instagram:**']) {
    const idx = text.indexOf(marker)
    if (idx !== -1) text = text.slice(0, idx)
  }
  // Header com o horário do slot na frente do número do prompt: "# 08:00 - Prompt 1".
  const header = slot ? `# ${slot} - Prompt ${seq}` : `# Prompt ${seq}`
  const out = []
  let headerDone = false
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (t === '' || t === '---') continue
    if (t.startsWith('# ')) { out.push(header); headerDone = true; continue }
    if (t.startsWith('**persona_id:**') || t.startsWith('**tipo:**')) continue
    out.push(line)
  }
  if (!headerDone) out.unshift(header)
  return out.join('\n')
}

// Código único da cena — o "join" do pipeline (manifest ↔ MP4 ↔ registro interno).
// Reutiliza o id interno estável do PocketBase (`[a-z0-9]{15}`, global e imutável) com
// prefixo `c_`, ficando URL/arquivo-safe (`[a-z0-9_]`). Estável por cena, NÃO sequencial
// por lote — dois lotes nunca colidem. Não precisa persistir campo novo: o id já existe.
function sceneCode(p) {
  return `c_${p.id}`
}

// Horário do slot em minutos do dia, a partir de post_slot ("HH:MM#seq").
// Extraído para escopo do módulo — usado tanto em buildMarkdown quanto em copyDayN.
function slotMinutes(p) {
  const [h, m] = (p.post_slot || '').split('#')[0].split(':').map(Number)
  return Number.isFinite(h) ? h * 60 + (m || 0) : Number.MAX_SAFE_INTEGER
}

export default function ProductionQueue() {
  // URL search params — o intervalo de datas vive na URL (PROD-08 + intervalo 05/09/2026):
  //   ?date=      início do intervalo
  //   ?dateEnd=   fim, OPCIONAL — vazio significa "só o dia de início", que é
  //               exatamente o que o link Calendário → Fila sempre significou.
  const [searchParams, setSearchParams] = useSearchParams()
  const filterDate = searchParams.get('date') || ''
  const filterDateEnd = searchParams.get('dateEnd') || ''
  const setDateRange = (start, end) => {
    const next = {}
    if (start) next.date = start
    if (end) next.dateEnd = end
    setSearchParams(next)
  }
  // Trocar/limpar o início nunca pode deixar um fim órfão pendurado na URL.
  const setFilterDate = (val) => setDateRange(val, val ? filterDateEnd : '')
  const setFilterDateEnd = (val) => setDateRange(filterDate, val)

  // filterPage and filterStatus remain local state (no URL sync needed)
  const [filterPage, setFilterPage] = useState('')
  const [filterStatus, setFilterStatus] = useState('')

  // D-02: N independent useCollection calls — primary drives loading, auxiliaries fill in.
  // Phase 6 realtime subscription — owner-scoped, wired to refetchPrompts on event + reconnect.
  // RequireAuth guarantees pb.authStore.record?.id is populated here (no null risk in practice).
  // ownerFilter guard (Pitfall 3): if id is somehow undefined, pass null instead of `owner = "null"`.
  const currentUserId = pb.authStore.record?.id
  const ownerFilter = currentUserId ? pb.filter('owner = {:id}', { id: currentUserId }) : null

  // D-07: compose server-side filter from owner + date + page (filterStatus is client-side,
  // low cardinality — already in the current page's items)
  // WR-05: filterDate comes from the URL (?date=) — build every clause via pb.filter()
  // so crafted values cannot inject operators into the filter expression.
  const dateBounds = dateRangeBounds(filterDate, filterDateEnd)
  const activeFilter = [
    ownerFilter,
    // PB stores date fields as "YYYY-MM-DD 00:00:00.000Z" — equality with a bare
    // YYYY-MM-DD never matches; filter as a range [início 00:00:00, fim 23:59:59].
    // Sem fim escolhido, dateRangeBounds devolve lo === hi: um dia só, como antes.
    dateBounds && pb.filter('production_date >= {:start} && production_date <= {:end}', {
      start: `${dateBounds.lo} 00:00:00`,
      end: `${dateBounds.hi} 23:59:59`,
    }),
    filterPage && pb.filter('page_id = {:p}', { p: filterPage }),
  ].filter(Boolean).join(' && ') || null

  // D-06: usePaginatedCollection replaces useCollection for generated_prompts (PROD-07)
  const {
    items: prompts,
    loading: lPrompts,
    error: ePrompts,
    hasMore,
    totalItems,
    loadMore,
    refetchFromStart: refetchPrompts
  } = usePaginatedCollection('generated_prompts', {
    filter: activeFilter,
    sort: 'production_date,post_slot'
  })

  const { data: personas } = useCollection('personas')
  const { data: pages } = useCollection('pages')
  const { data: scenarios } = useCollection('scenarios')

  // Phase 29: export templates
  const { templates: exportTemplates, defaultTemplate } = useExportTemplates()
  const [selectedTemplateId, setSelectedTemplateId] = useState(null)

  // Pre-select defaultTemplate on first load (when user hasn't made a choice yet)
  useEffect(() => {
    if (defaultTemplate && selectedTemplateId === null) {
      setSelectedTemplateId(defaultTemplate.id)
    }
  }, [defaultTemplate, selectedTemplateId])

  // Derive the active template: explicit selection → defaultTemplate → null (fallback)
  const selectedTemplate = useMemo(() => {
    if (selectedTemplateId) {
      return exportTemplates.find(t => t.id === selectedTemplateId) ?? defaultTemplate
    }
    return defaultTemplate
  }, [selectedTemplateId, exportTemplates, defaultTemplate])

  // True when the user picked a template other than the default — surfaces the
  // "Limpar filtros" affordance so the export template can be reset to default.
  const templateChanged = !!defaultTemplate && selectedTemplateId != null && selectedTemplateId !== defaultTemplate.id

  useRealtimeCollection('generated_prompts', {
    filter: ownerFilter,
    onEvent: refetchPrompts,   // every record change → full refetch (D-02)
    onConnect: refetchPrompts, // (re)connect → refetch to close missed-events window (D-03)
  })

  // PROD-06: Realtime indicator — ⚡ when connected, 🔴 when offline
  // Note: pb.realtime.onDisconnect is a singleton — only Queue uses it in Phase 18.
  // Cleanup restores = undefined to avoid leaking the handler on unmount.
  const [rtOnline, setRtOnline] = useState(() => pb.realtime.isConnected)
  useEffect(() => {
    pb.realtime.onDisconnect = () => setRtOnline(false)
    const connectPromise = pb.realtime.subscribe('PB_CONNECT', () => setRtOnline(true))
    const interval = setInterval(() => {
      if (!pb.realtime.isConnected) {
        // WR-07: real polling fallback — while the SSE stream is down, a successful
        // health check means the server is reachable, so refetch the data instead
        // of letting the queue go stale (the SDK keeps retrying the EventSource).
        fetch(`${import.meta.env.VITE_PB_URL}/api/health`)
          .then(res => { if (res.ok) refetchPrompts() })
          .catch(() => {})
      }
    }, 15000)
    return () => {
      pb.realtime.onDisconnect = undefined
      connectPromise.then(u => u()).catch(() => {})
      clearInterval(interval)
    }
  }, [refetchPrompts])

  const [copiedIds, setCopiedIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('pq_copied_prompts') || '[]')) } catch { return new Set() }
  })
  const [copiedCaptionIds, setCopiedCaptionIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('pq_copied_captions') || '[]')) } catch { return new Set() }
  })
  const [viewPrompt, setViewPrompt] = useState(null)

  // D-09 #4: optimistic overrides map keyed by prompt id — `{[id]: {status: nextStatus}}`.
  const [pending, setPending] = useState({})
  const [inlineError, setInlineError] = useState('')
  const [exporting, setExporting] = useState(false)

  // PROD-05: modal confirmation for "Marcar tudo postado"
  const [showConfirmDate, setShowConfirmDate] = useState(null)

  // WR-08: date dropdown options must be independent of the active date filter —
  // `prompts` is already server-filtered by filterDate and truncated to loaded
  // pages, so deriving options from it collapses the dropdown to the selected
  // date. Fetch a lightweight fields-projected list (owner + page scoped, no
  // date clause) just for the options.
  const dateOptionsFilter = [
    ownerFilter,
    filterPage && pb.filter('page_id = {:p}', { p: filterPage }),
  ].filter(Boolean).join(' && ') || null

  const [dateOptions, setDateOptions] = useState([])
  useEffect(() => {
    let cancelled = false
    const requestKey = `queueDateOptions:${++__dateOptionsSeq}`
    pb.collection('generated_prompts')
      .getFullList({ filter: dateOptionsFilter, sort: 'production_date', fields: 'production_date', requestKey })
      .then(records => {
        if (cancelled) return
        setDateOptions([...new Set(records.map(r => pbDateOnly(r.production_date)))])
      })
      .catch(() => {}) // non-fatal — dropdown degrades to dates from the loaded window
    return () => {
      cancelled = true
      pb.cancelRequest(requestKey)
    }
  }, [dateOptionsFilter])

  // Unique dates for the dropdown: options fetch ∪ loaded items, and ALWAYS the
  // active ?date= (a Calendar link to an empty day must still show as selected).
  const uniqueDates = useMemo(() => {
    const set = new Set(dateOptions)
    for (const p of prompts ?? []) set.add(pbDateOnly(p.production_date))
    if (filterDate) set.add(filterDate)
    if (filterDateEnd) set.add(filterDateEnd)
    return [...set].sort()
  }, [dateOptions, prompts, filterDate, filterDateEnd])

  // Opções do "até": só datas a partir do início escolhido — um fim anterior ao
  // início não é escolha válida na UI (o dateRangeBounds ainda troca as pontas se
  // vier invertido pela URL).
  const endDateOptions = useMemo(
    () => (filterDate ? uniqueDates.filter(d => d >= filterDate) : []),
    [uniqueDates, filterDate]
  )

  // Page filter options — derived from the full `pages` collection, NOT from
  // the server-filtered `prompts`. Deriving from `prompts` collapsed the dropdown
  // to "Todas + a página selecionada" (same class as the date-dropdown WR-08 bug),
  // forcing a round-trip through "Todas" to switch pages.
  const usedPages = useMemo(() => {
    return (pages ?? [])
      .map(p => ({ id: p.id, name: p.page_name || p.id }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [pages])

  // Filtered prompts — filterStatus is client-side (low cardinality, already on current page)
  const filtered = useMemo(() => {
    let result = prompts ?? []
    if (filterStatus) result = result.filter(p => p.status === filterStatus)
    return result.slice().sort((a, b) => a.production_date.localeCompare(b.production_date))
  }, [prompts, filterStatus])

  // Group by date
  const groupedByDate = useMemo(() => {
    const groups = {}
    for (const p of filtered) {
      const d = pbDateOnly(p.production_date)
      if (!groups[d]) groups[d] = []
      groups[d].push(p)
    }
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b))
  }, [filtered])

  // Stats — read from `prompts` with optimistic `pending` overlay so the pill counts move with UI flips.
  const effectiveStatus = (p) => pending[p.id]?.status ?? p.status
  const stats = useMemo(() => {
    const list = prompts ?? []
    return {
      // WR-04: true server-side total for the active filter (loaded window may be smaller)
      total: totalItems,
      generated: list.filter(p => effectiveStatus(p) === 'generated').length,
      video_ready: list.filter(p => effectiveStatus(p) === 'video_ready').length,
      posted: list.filter(p => effectiveStatus(p) === 'posted').length,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompts, pending, totalItems])

  // Find next prompt to process (first non-posted, prefer generated over video_ready)
  const nextPrompt = useMemo(() =>
    (prompts ?? []).find(p => effectiveStatus(p) === 'generated') ||
    (prompts ?? []).find(p => effectiveStatus(p) === 'video_ready')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  , [prompts, pending])

  // ─── State guards (D-09 #1 + #2) — MUST come after all hooks ─────────────
  // WR-01: full-page loader only on the INITIAL load (no items yet) — keeps the
  // list mounted during loadMore so the button's "Carregando…" state is reachable.
  if (lPrompts && prompts.length === 0) return <LoadingState label="Carregando prompts…" />
  if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />

  async function advanceStatus(id) {
    const prev = (prompts ?? []).find(p => p.id === id)
    if (!prev) return
    const currentStatus = pending[id]?.status ?? prev.status
    // WR-03: posted is terminal — re-clicking must not rewrite the original used_at.
    if (currentStatus === 'posted') return
    const nextStatus = currentStatus === 'generated' ? 'video_ready' : 'posted'
    // Optimistic flip
    setPending(m => ({ ...m, [id]: { status: nextStatus } }))
    setInlineError('')
    try {
      await updateItem('generated_prompts', id, {
        status: nextStatus,
        used_at: nextStatus === 'posted' ? new Date().toISOString() : prev.used_at
      })
      setPending(m => { const { [id]: _omit, ...rest } = m; return rest })
      refetchPrompts()
    } catch (err) {
      // Rollback
      setPending(m => { const { [id]: _omit, ...rest } = m; return rest })
      setInlineError(mapPbError(err).message)
    }
  }

  async function copyAndAdvance(prompt) {
    const text = prompt.final_prompt
    try {
      await copyToClipboard(text)
    } catch (err) {
      setInlineError(`Erro ao copiar: ${err.message}`)
      return
    }
    setCopiedIds(prev => {
      const next = new Set([...prev, prompt.id])
      localStorage.setItem('pq_copied_prompts', JSON.stringify([...next]))
      return next
    })
    // Auto-advance from generated to video_ready
    if (prompt.status === 'generated') {
      advanceStatus(prompt.id)
    }
  }

  function copyNext() {
    if (!nextPrompt) return
    copyAndAdvance(nextPrompt)
  }

  function extractCaption(prompt) {
    if (!prompt) return null
    const mainMarker = '**📱 LEGENDA PARA O REELS:**'
    const legacyMarker = '**legenda_instagram:**'

    let idx = prompt.indexOf(mainMarker)
    if (idx !== -1) {
      let caption = prompt.substring(idx + mainMarker.length).trim()
      const sepIdx = caption.indexOf('\n---\n')
      if (sepIdx !== -1) caption = caption.substring(0, sepIdx).trim()
      return caption
    }

    idx = prompt.indexOf(legacyMarker)
    if (idx !== -1) {
      return prompt.substring(idx + legacyMarker.length).trim()
    }

    return null
  }

  // VAR-06/F1: read persisted caption first, fall back to legacy parse.
  function getCaption(p) {
    return p.caption || extractCaption(p.final_prompt) || ''
  }

  async function copyCaption(p) {
    const caption = getCaption(p)
    if (!caption) return
    try {
      await copyToClipboard(caption)
    } catch (err) {
      setInlineError(`Erro ao copiar legenda: ${err.message}`)
      return
    }
    setCopiedCaptionIds(prev => {
      const next = new Set([...prev, p.id])
      localStorage.setItem('pq_copied_captions', JSON.stringify([...next]))
      return next
    })
  }

  // Monta o markdown de export (instrução Veo3 + seções por página) para qualquer lista.
  function buildMarkdown(list) {
    // Sub-agrupa por página preservando a ordem de aparição na fila.
    const sectionsByPage = []
    const indexByPage = new Map()
    for (const p of list) {
      const key = p.page_id || '__none__'
      if (!indexByPage.has(key)) {
        indexByPage.set(key, sectionsByPage.length)
        sectionsByPage.push({ pageId: p.page_id || null, prompts: [] })
      }
      sectionsByPage[indexByPage.get(key)].prompts.push(p)
    }

    // Cada página: marcador + prompts em ordem cronológica, numerados a partir de 1,
    // separados por '---'. A instrução do agente (EXPORT_INSTRUCTION) lidera cada bloco
    // de 5 prompts (prompt 1, 6, 11…) para facilitar copiar/colar no flow.
    const sections = sectionsByPage.map(({ pageId, prompts: pagePrompts }) => {
      const pageName = pageId ? getPageName(pageId) : '(Sem página)'
      const marker = `${PAGE_MARKER_PREFIX} Página: ${pageName}`
      const ordered = pagePrompts.slice().sort((a, b) => {
        const d = pbDateOnly(a.production_date).localeCompare(pbDateOnly(b.production_date))
        return d !== 0 ? d : slotMinutes(a) - slotMinutes(b)
      })
      const blocks = ordered.map((p, i) => {
        const slot = (p.post_slot || '').split('#')[0]
        // Phase 29: use renderTemplate when a template is selected; fall back to legacy
        const formatted = selectedTemplate
          ? renderTemplate(p, selectedTemplate, { seq: i + 1, slot, pageName, caption: p.caption || '' })
          : formatPromptForExport(p.final_prompt, i + 1, slot)
        // Carimba o código único no topo do bloco → prefixo do nome do MP4 (ver EXPORT_INSTRUCTION).
        const withCode = `código: ${sceneCode(p)}\n${formatted}`
        return i % 5 === 0 ? `${EXPORT_INSTRUCTION}\n${withCode}` : withCode
      })
      return `${marker}\n${blocks.join('\n---\n')}`
    })

    return `${sections.join('\n')}\n`
  }

  // Nome do arquivo conforme o filtro de data ativo (base varia por tipo de export).
  // Intervalo de vários dias vira "<base>-<início>_a_<fim>" para o arquivo dizer
  // sozinho o que carrega dentro.
  function exportFilename(ext, base = 'prompts') {
    const suffix = !dateBounds
      ? 'todos'
      : dateBounds.lo === dateBounds.hi
        ? dateBounds.lo
        : `${dateBounds.lo}_a_${dateBounds.hi}`
    return `${base}-${suffix}.${ext}`
  }

  // ISO wall-clock "YYYY-MM-DDTHH:MM" a partir de production_date + post_slot ("HH:MM#seq").
  // Sem timezone/offset — o fuso é resolvido no yesbot pelo `timezone` da página (yb_pages).
  function formatDatetimeIso(p) {
    const date = pbDateOnly(p.production_date) // já vem "YYYY-MM-DD"
    const time = (p.post_slot || '').split('#')[0]
    return time ? `${date}T${time}` : date
  }

  // Título curto: primeiras 4 palavras da legenda extraída (fallback do gancho).
  function captionTitle(p) {
    const caption = getCaption(p) || ''
    return caption.split(/\s+/).filter(Boolean).slice(0, 4).join(' ')
  }

  // Gancho/pergunta que puxa reação → vira o `title` do Reel (campo separado da legenda).
  // Reaproveita a pergunta que já mora na legenda: prefere o span invertido "¿…?" (espanhol),
  // depois qualquer frase terminada em "?". Sem pergunta clara, cai nas 4 primeiras palavras.
  function titleHook(p) {
    const caption = getCaption(p) || ''
    const inverted = caption.match(/¿[^?]*\?/)
    if (inverted) return inverted[0].trim()
    const question = caption.match(/[^.?!¿¡\n]*\?/)
    if (question && question[0].trim()) return question[0].trim()
    return captionTitle(p)
  }

  // Exports do conjunto filtrado ativo (página/data/status).
  //
  // ⚠️ Os exports NÃO podem sair de `filtered`: `prompts` é só a janela paginada
  // (50 por página), então um intervalo de vários dias exportado da tela cortaria
  // linhas em silêncio — o arquivo sairia "completo" com metade dos prompts.
  // Buscamos o conjunto inteiro do filtro no servidor antes de montar o arquivo.
  async function fetchFilteredAll() {
    const records = await pb.collection('generated_prompts').getFullList({
      filter: activeFilter,
      sort: 'production_date,post_slot',
    })
    // filterStatus é client-side (mesma regra do `filtered`).
    return filterStatus ? records.filter(p => p.status === filterStatus) : records
  }

  // Envelope comum dos três exports: busca tudo, monta, avisa erro na tela.
  async function runExport(build) {
    if (filtered.length === 0 || exporting) return
    setInlineError('')
    setExporting(true)
    try {
      const list = await fetchFilteredAll()
      if (list.length > 0) build(list)
    } catch (err) {
      setInlineError(`Erro ao exportar: ${mapPbError(err).message}`)
    } finally {
      setExporting(false)
    }
  }

  // MD-vídeos: roteiro de produção Veo3 (o texto que se cola no Flow).
  function exportMd() {
    return runExport(list => exportAsMarkdown(buildMarkdown(list), exportFilename('md', 'videos')))
  }

  // JSON-legenda: manifest de autopost (uma linha por reel — code/page/title/caption/datetime).
  function exportJson() {
    return runExport(list => {
      const data = list.map(p => ({
        code: sceneCode(p),
        page: getPageName(p.page_id),
        title: titleHook(p),
        caption: getCaption(p),
        datetime: formatDatetimeIso(p),
        type: 'reel',
        ai: 1,
      }))
      exportAsJson(JSON.stringify(data, null, 2), exportFilename('json', 'legenda'))
    })
  }

  // JSON-vídeos: versão estruturada dos mesmos dados que saem no MD, um objeto por prompt.
  // persona = @handle + descrição (re-derivada da persona); demais blocos vêm do final_prompt.
  // Sempre ordenado por página → data → horário.
  function exportVideosJson() {
    return runExport(list => {
      const rows = list.map(p => {
        const personaRec = personas?.find(x => x.id === p.persona_id)
        const blocks = parsePromptBlocks(p.final_prompt)
        return {
          codigo: sceneCode(p),
          titulo: titleHook(p),
          persona: personaRec ? buildPersonaField(personaRec) : blocks.persona,
          cenario: blocks.cenario,
          wardrobe: blocks.wardrobe,
          speech: blocks.speech,
          technical: blocks.technical,
          negative: blocks.negative,
          _page: getPageName(p.page_id),
          _date: pbDateOnly(p.production_date),
          _slotMin: slotMinutes(p),
        }
      })
      exportAsJson(JSON.stringify(buildVideosJson(rows), null, 2), exportFilename('json', 'videos'))
    })
  }

  // D-09 #4 bulk variant — Promise.all of per-record updateItem; reconcile via refetch.
  // WR-04: fetch the day's records server-side — the loaded page window may not
  // contain the whole day (50/page can straddle a day boundary), and the modal
  // promises "todos os prompts" of the date.
  async function markDayPosted(date) {
    setInlineError('')
    try {
      const dayRecords = await pb.collection('generated_prompts').getFullList({
        filter: [
          ownerFilter,
          // Same range trick as activeFilter — PB date fields never equal a bare YYYY-MM-DD.
          pb.filter('production_date >= {:start} && production_date <= {:end} && status != "posted"', {
            start: `${date} 00:00:00`,
            end: `${date} 23:59:59`,
          }),
        ].filter(Boolean).join(' && '),
      })
      await Promise.all(dayRecords.map(p =>
        updateItem('generated_prompts', p.id, { status: 'posted', used_at: new Date().toISOString() })
      ))
      refetchPrompts()
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetchPrompts()  // reconcile partial successes
    }
  }

  // PROD-01/D-01/D-05: copy top-N generated prompts for a day in Flow agent format.
  // text is pre-computed synchronously BEFORE the first await (Safari clipboard pitfall).
  async function copyDayN(date, dayPrompts) {
    const generatedDay = dayPrompts
      .filter(p => effectiveStatus(p) === 'generated')
      .sort((a, b) => slotMinutes(a) - slotMinutes(b))
      .slice(0, 5)

    if (generatedDay.length === 0) return

    // D-05: same format as Export MD; pre-compute before first await (Safari pitfall)
    const text = buildMarkdown(generatedDay)
    try {
      await copyToClipboard(text)
    } catch (err) {
      setInlineError(`Erro ao copiar: ${err.message}`)
      return  // T-18-05: status does NOT advance on clipboard failure
    }

    // Cópia bem-sucedida — marcar copied_for_flow_at + status video_ready (D-03)
    // WR-02: mirror markDayPosted — catch partial failures, refetch to reconcile.
    setInlineError('')
    try {
      await Promise.all(generatedDay.map(p =>
        updateItem('generated_prompts', p.id, {
          copied_for_flow_at: new Date().toISOString(),
          status: 'video_ready'
        })
      ))
    } catch (err) {
      setInlineError(mapPbError(err).message)
    } finally {
      // Bulk operation exception: full reload after bulk mutation is permitted (UI-SPEC PROD-07)
      refetchPrompts() // reconcile partial successes either way
    }
  }

  function getPageName(pageId) {
    return pages?.find(p => p.id === pageId)?.page_name ?? pageId ?? '(Sem página)'
  }

  function getPersonaName(personaId) {
    return personas?.find(p => p.id === personaId)?.persona_name ?? personaId ?? '—'
  }

  function getScenarioName(scenarioId) {
    if (!scenarioId) return null
    return scenarios?.find(s => s.id === scenarioId)?.scenario_name ?? scenarioId
  }

  function formatDateLabel(dateStr) {
    return new Date(pbDateOnly(dateStr) + 'T12:00:00').toLocaleDateString('pt-BR', {
      weekday: 'short', day: '2-digit', month: 'short'
    })
  }

  // Empty state — only when NO filter is active. With an active filter that yields
  // zero rows we must keep the filter bar visible; otherwise the empty-state replaces
  // the whole page and the user is stuck (can't switch or clear the filter — the
  // original "travamento" bug). Filtered-but-empty is handled inline below.
  const hasActiveFilter = !!(filterStatus || filterDate || filterDateEnd || filterPage)
  if (prompts.length === 0 && !hasMore && !hasActiveFilter) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Production Queue</h1>
            <p className="text-gray-500 text-sm">Gerencie o fluxo: Prompt → Veo3 → Postado</p>
          </div>
        </div>
        <EmptyState
          icon={ListChecks}
          heading="Nenhum prompt salvo"
          body='Gere prompts no Bulk Generator e salve para vê-los aqui.'
        />
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Production Queue</h1>
          <p className="text-gray-500 text-sm">Gerencie o fluxo: Prompt → Veo3 → Postado</p>
        </div>
        {nextPrompt && (
          <button
            onClick={copyNext}
            className="btn-primary flex items-center gap-2 px-6 py-3 text-base animate-pulse hover:animate-none"
          >
            <Copy className="w-5 h-5" />
            Copiar Próximo Prompt
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="card text-center">
          <p className="text-3xl font-bold text-white">{stats.total}</p>
          <p className="text-xs text-gray-500">Total</p>
        </div>
        <button onClick={() => setFilterStatus(filterStatus === 'generated' ? '' : 'generated')} className={`card text-center transition ${filterStatus === 'generated' ? 'ring-2 ring-gray-400' : ''}`}>
          <p className="text-3xl font-bold text-gray-400">{stats.generated}</p>
          <p className="text-xs text-gray-500">Aguardando Veo3</p>
        </button>
        <button onClick={() => setFilterStatus(filterStatus === 'video_ready' ? '' : 'video_ready')} className={`card text-center transition ${filterStatus === 'video_ready' ? 'ring-2 ring-brand-yellow' : ''}`}>
          <p className="text-3xl font-bold text-brand-yellow">{stats.video_ready}</p>
          <p className="text-xs text-gray-500">Vídeo Pronto</p>
        </button>
        <button onClick={() => setFilterStatus(filterStatus === 'posted' ? '' : 'posted')} className={`card text-center transition ${filterStatus === 'posted' ? 'ring-2 ring-brand-green' : ''}`}>
          <p className="text-3xl font-bold text-brand-green">{stats.posted}</p>
          <p className="text-xs text-gray-500">Postado</p>
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4">
        <Filter className="w-4 h-4 text-gray-400" />
        <select
          className="select-field w-48 text-xs"
          value={filterPage}
          onChange={e => setFilterPage(e.target.value)}
        >
          <option value="">Todas as páginas</option>
          {usedPages.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        {/* Intervalo de datas. "De" sozinho continua valendo UM dia (é o que o
            link do Calendário manda); escolher o "até" junta vários dias na fila
            — e, por consequência, num único arquivo de export. */}
        <select
          className="select-field w-44 text-xs"
          value={filterDate}
          onChange={e => setFilterDate(e.target.value)}
          title="Data inicial"
        >
          <option value="">Todas as datas</option>
          {uniqueDates.map(d => (
            <option key={d} value={d}>{formatDateLabel(d)}</option>
          ))}
        </select>
        <span className="text-xs text-gray-500">até</span>
        <select
          className="select-field w-44 text-xs disabled:opacity-40"
          value={filterDateEnd}
          onChange={e => setFilterDateEnd(e.target.value)}
          disabled={!filterDate}
          title={filterDate ? 'Data final do intervalo' : 'Escolha a data inicial primeiro'}
        >
          <option value="">{filterDate ? 'mesmo dia' : '—'}</option>
          {endDateOptions.map(d => (
            <option key={d} value={d}>{formatDateLabel(d)}</option>
          ))}
        </select>
        {(filterStatus || filterDate || filterDateEnd || filterPage || templateChanged) && (
          <button onClick={() => { setFilterStatus(''); setFilterDate(''); setFilterPage(''); setSelectedTemplateId(defaultTemplate?.id ?? null) }} className="text-xs text-gray-500 hover:text-white">
            Limpar filtros
          </button>
        )}
        <div className="ml-auto flex items-center gap-3">
          {/* PROD-06: Realtime indicator pill */}
          <span
            className="flex items-center gap-1 px-2 py-1 rounded bg-dark-700"
            title={rtOnline ? 'Realtime conectado' : 'Realtime desconectado'}
          >
            {rtOnline
              ? <Zap className="w-3.5 h-3.5 text-brand-primary" />
              : <WifiOff className="w-3.5 h-3.5 text-brand-red" />
            }
            <span className={`text-xs ${rtOnline ? 'text-brand-primary' : 'text-brand-red'}`}>
              {rtOnline ? 'ao vivo' : 'offline'}
            </span>
          </span>
          {exportTemplates.length > 0 && (
            <select
              className="select-field text-xs w-44"
              value={selectedTemplateId ?? ''}
              onChange={e => setSelectedTemplateId(e.target.value || null)}
              title="Template de exportação"
            >
              {exportTemplates.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}{t.is_default ? ' (padrão)' : ''}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={exportMd}
            disabled={filtered.length === 0 || exporting}
            className="text-xs text-gray-400 hover:text-white flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Roteiro de produção Veo3 (Markdown) — todo o filtro atual, inclusive o que ainda não carregou na tela"
          >
            <Download className="w-3 h-3" /> MD-vídeos
          </button>
          <button
            onClick={exportJson}
            disabled={filtered.length === 0 || exporting}
            className="text-xs text-gray-400 hover:text-white flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Manifest de autopost (JSON) — legenda por reel, todo o filtro atual"
          >
            <FileText className="w-3 h-3" /> JSON-legenda
          </button>
          <button
            onClick={exportVideosJson}
            disabled={filtered.length === 0 || exporting}
            className="text-xs text-gray-400 hover:text-white flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Dados de vídeo (JSON estruturado) — todo o filtro atual, ordenado por página e horário"
          >
            <FileText className="w-3 h-3" /> JSON-vídeos
          </button>
        </div>
      </div>

      {/* Inline error (D-09 #4 rollback surface) */}
      {inlineError && (
        <p className="text-brand-red text-sm mb-3">{inlineError}</p>
      )}

      {/* Queue by Date */}
      <div className="space-y-6">
        {filtered.length === 0 && (
          <p className="text-gray-500 text-sm py-8 text-center">
            Nenhum prompt para este filtro. Ajuste os filtros ou use "Limpar filtros".
          </p>
        )}
        {groupedByDate.map(([date, dayPrompts]) => {
          const dayStats = {
            generated: dayPrompts.filter(p => effectiveStatus(p) === 'generated').length,
            video_ready: dayPrompts.filter(p => effectiveStatus(p) === 'video_ready').length,
            posted: dayPrompts.filter(p => effectiveStatus(p) === 'posted').length,
          }
          const allPosted = dayStats.posted === dayPrompts.length

          // PROD-01/D-04: dynamic label — "Copiar 5" when ≥5, "Copiar N" when N<5, null when 0
          const nToCopy = dayPrompts.filter(p => effectiveStatus(p) === 'generated').length
          const copyLabel = nToCopy === 0 ? null : nToCopy >= 5 ? 'Copiar 5' : `Copiar ${nToCopy}`

          return (
            <div key={date}>
              <div className="flex items-center gap-3 mb-3">
                <h2 className="text-lg font-bold">
                  {new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
                </h2>
                <span className="text-xs px-2 py-0.5 bg-dark-600 rounded">{dayPrompts.length} prompts</span>
                {dayStats.generated > 0 && <span className="text-xs px-2 py-0.5 bg-gray-500/10 text-gray-400 rounded">{dayStats.generated} aguardando</span>}
                {dayStats.video_ready > 0 && <span className="text-xs px-2 py-0.5 bg-brand-yellow/10 text-brand-yellow rounded">{dayStats.video_ready} prontos</span>}
                {dayStats.posted > 0 && <span className="text-xs px-2 py-0.5 bg-brand-green/10 text-brand-green rounded">{dayStats.posted} postados</span>}
                <div className="ml-auto flex gap-2">
                  {/* PROD-01/D-01: "Copiar N" button — same row as "Marcar tudo postado" */}
                  {copyLabel && (
                    <button
                      onClick={() => copyDayN(date, dayPrompts)}
                      className="text-xs text-brand-primary hover:underline flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" /> {copyLabel}
                    </button>
                  )}
                  {!allPosted && (
                    <button
                      onClick={() => setShowConfirmDate(date)}
                      className="text-xs text-brand-green hover:underline flex items-center gap-1"
                    >
                      <CheckCircle className="w-3 h-3" /> Marcar tudo postado
                    </button>
                  )}
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full h-1.5 bg-dark-600 rounded-full mb-3 overflow-hidden">
                <div className="h-full flex">
                  <div className="bg-brand-green transition-all" style={{ width: `${(dayStats.posted / dayPrompts.length) * 100}%` }} />
                  <div className="bg-brand-yellow transition-all" style={{ width: `${(dayStats.video_ready / dayPrompts.length) * 100}%` }} />
                </div>
              </div>

              <div className="space-y-2">
                {dayPrompts.map(p => {
                  const displayStatus = effectiveStatus(p)
                  const statusInfo = STATUS_FLOW.find(s => s.key === displayStatus) || STATUS_FLOW[0]
                  const StatusIcon = statusInfo.icon
                  const isCopied = copiedIds.has(p.id)
                  const isNext = nextPrompt?.id === p.id

                  const reviewerIconInfo = getReviewerIcon(p)
                  const ReviewerIcon = reviewerIconInfo?.icon
                  return (
                    <div key={p.id} className={`flex items-center gap-3 p-3 rounded-lg transition ${isNext ? 'bg-brand-primary/5 border border-brand-primary/30' : 'bg-dark-800 border border-dark-700'}`}>
                      {/* Status */}
                      <button
                        onClick={() => advanceStatus(p.id)}
                        disabled={displayStatus === 'posted'}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium ${statusInfo.bg} ${statusInfo.color} hover:brightness-125 transition min-w-[110px] disabled:cursor-default disabled:hover:brightness-100`}
                        title={displayStatus === 'posted' ? 'Postado' : 'Clique para avançar status'}
                      >
                        <StatusIcon className="w-3.5 h-3.5" />
                        {statusInfo.label}
                        {displayStatus !== 'posted' && <ArrowRight className="w-3 h-3 ml-auto opacity-50" />}
                      </button>

                      {/* D-07: Reviewer badge compacto — ícone com tooltip (ortogonal ao status) */}
                      {ReviewerIcon && (
                        <ReviewerIcon
                          className={`w-3.5 h-3.5 flex-shrink-0 ${reviewerIconInfo.color}`}
                          title={reviewerIconInfo.title}
                        />
                      )}

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-xs text-gray-500">{getPageName(p.page_id)}</span>
                          <span className="text-xs text-gray-600">·</span>
                          <span className="text-xs text-gray-500">{getPersonaName(p.persona_id)}</span>
                          {getScenarioName(p.scenario_id) && (
                            <>
                              <span className="text-xs text-gray-600">·</span>
                              <span className="text-xs text-brand-primary/70">{getScenarioName(p.scenario_id)}</span>
                            </>
                          )}
                        </div>
                        <p className="text-sm text-gray-300 truncate">
                          {p.final_prompt?.split('"')[1]?.substring(0, 80) || '...'}
                        </p>
                      </div>

                      {/* Next indicator */}
                      {isNext && <span className="text-xs px-2 py-0.5 bg-brand-primary/20 text-brand-primary rounded font-medium">PRÓXIMO</span>}

                      {/* Actions */}
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => copyAndAdvance(p)}
                          className={`p-1.5 rounded transition ${isCopied ? 'bg-brand-green/20 text-brand-green' : 'hover:bg-dark-600 text-gray-500 hover:text-white'}`}
                          title="Copiar prompt"
                        >
                          {isCopied ? <CheckCircle className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        {getCaption(p) && (
                          <button
                            onClick={() => copyCaption(p)}
                            className={`p-1.5 rounded transition ${copiedCaptionIds.has(p.id) ? 'bg-brand-yellow/20 text-brand-yellow' : 'hover:bg-dark-600 text-gray-500 hover:text-white'}`}
                            title="Copiar legenda"
                          >
                            {copiedCaptionIds.has(p.id) ? <CheckCircle className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        <button onClick={() => setViewPrompt(p)} className="p-1.5 hover:bg-dark-600 rounded text-gray-500 hover:text-white" title="Ver prompt">
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {/* PROD-07: "Carregar mais" button — appears when there are more pages */}
      {hasMore && (
        <div className="flex justify-center mt-4">
          <button
            onClick={loadMore}
            disabled={lPrompts}
            className="btn-secondary text-sm"
          >
            {lPrompts ? 'Carregando…' : 'Carregar mais'}
          </button>
        </div>
      )}

      {/* PROD-05: Modal confirmação "Marcar tudo postado" */}
      {showConfirmDate && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl p-6 max-w-sm w-full">
            <p className="text-sm text-gray-300 mb-4">
              Marcar todos os prompts de{' '}
              <strong>{formatDateLabel(showConfirmDate)}</strong> como postados?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => { markDayPosted(showConfirmDate); setShowConfirmDate(null) }}
                className="btn-success flex-1"
              >
                Confirmar
              </button>
              <button
                onClick={() => setShowConfirmDate(null)}
                className="btn-secondary flex-1"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Modal */}
      {viewPrompt && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-3xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-bold">{getPageName(viewPrompt.page_id)}</h2>
                {/* FIX-10: formatted date instead of raw ISO string */}
                <span className="text-sm text-gray-500">{formatDateLabel(pbDateOnly(viewPrompt.production_date))}</span>
              </div>
              <button onClick={() => setViewPrompt(null)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono bg-dark-900 rounded-lg p-4">
              {viewPrompt.final_prompt}
            </pre>
            {/* D-07: reviewer detail in modal */}
            {viewPrompt.reviewer_reason ? (
              <div className={`mt-3 px-3 py-2 rounded text-xs ${viewPrompt.reviewer_pass ? 'bg-brand-green/10 text-brand-green' : 'bg-brand-red/10 text-brand-red'}`}>
                <span className="font-semibold">Revisão: </span>
                {viewPrompt.reviewer_pass ? 'Aprovado' : 'Rejeitado'}
                {viewPrompt.reviewer_score !== null && viewPrompt.reviewer_score !== undefined ? ` (${viewPrompt.reviewer_score}/10)` : ''}
                {viewPrompt.reviewer_reason ? ` — ${viewPrompt.reviewer_reason}` : ''}
              </div>
            ) : null}
            <div className="flex gap-3 mt-4">
              <button onClick={() => copyAndAdvance(viewPrompt)} className="btn-primary flex items-center gap-2">
                <Copy className="w-4 h-4" /> Copiar Prompt
              </button>
              {getCaption(viewPrompt) && (
                <button onClick={() => copyCaption(viewPrompt)} className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition ${copiedCaptionIds.has(viewPrompt.id) ? 'bg-brand-yellow/20 text-brand-yellow' : 'bg-dark-600 text-gray-300 hover:text-white'}`}>
                  {copiedCaptionIds.has(viewPrompt.id) ? <CheckCircle className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                  {copiedCaptionIds.has(viewPrompt.id) ? 'Copiada!' : 'Copiar Legenda'}
                </button>
              )}
              <button onClick={() => advanceStatus(viewPrompt.id)} className="btn-secondary flex items-center gap-2">
                <ArrowRight className="w-4 h-4" /> Avançar Status
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
