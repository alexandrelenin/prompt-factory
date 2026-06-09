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
 * Pitfall 5 (RESEARCH §"Optimistic mutation"): without rollback, a failed
 * advanceStatus leaves the UI showing the next status while the server still
 * has the previous — the `pending` overrides map + try/catch handles this.
 */
import { useState, useMemo } from 'react'
import { updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useRealtimeCollection } from '../lib/realtime'
import pb from '../lib/pb'
import { mapPbError } from '../lib/pbError'
import { pbDateOnly } from '../lib/dates'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { copyToClipboard, exportAsMarkdown, exportAsJson } from '../lib/exportUtils'
import {
  CheckCircle, Copy, Download, Eye, X,
  ArrowRight, Filter, Clipboard, Send, Video, FileText, ListChecks
} from 'lucide-react'

const STATUS_FLOW = [
  { key: 'generated', label: 'Gerado', icon: Clipboard, color: 'text-gray-400', bg: 'bg-gray-500/10' },
  { key: 'video_ready', label: 'Vídeo Pronto', icon: Video, color: 'text-brand-yellow', bg: 'bg-brand-yellow/10' },
  { key: 'posted', label: 'Postado', icon: Send, color: 'text-brand-green', bg: 'bg-brand-green/10' },
]

// Instrução fixa no topo do "Export dia" — direciona o agente Veo3 a gerar e renomear os vídeos.
const EXPORT_INSTRUCTION = "Aja como meu assistente de produção de vídeos. Vou te enviar uma lista de prompts. Para cada um: 1) Gere um vídeo usando o modelo Veo 3.1 - fast, na proporção 9:16 e duração de 8 segundos. 2) Renomeie o arquivo no grid para o formato '[Número Sequencial] - [4 primeiras palavras da fala]'. Processe todos os itens da lista em paralelo. Aqui estão os prompts:"

// Marcador de separação de página no export (20 traços).
const PAGE_MARKER_PREFIX = '-'.repeat(20)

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

export default function ProductionQueue() {
  // D-02: N independent useCollection calls — primary drives loading, auxiliaries fill in.
  const { data: prompts, loading: lPrompts, error: ePrompts, refetch: refetchPrompts } = useCollection('generated_prompts')
  const { data: personas } = useCollection('personas')
  const { data: pages } = useCollection('pages')
  const { data: scenarios } = useCollection('scenarios')

  // Phase 6 realtime subscription — owner-scoped, wired to refetchPrompts on event + reconnect.
  // RequireAuth guarantees pb.authStore.record?.id is populated here (no null risk in practice).
  // ownerFilter guard (Pitfall 3): if id is somehow undefined, pass null instead of `owner = "null"`.
  const currentUserId = pb.authStore.record?.id
  const ownerFilter = currentUserId ? `owner = "${currentUserId}"` : null
  useRealtimeCollection('generated_prompts', {
    filter: ownerFilter,
    onEvent: refetchPrompts,   // every record change → full refetch (D-02)
    onConnect: refetchPrompts, // (re)connect → refetch to close missed-events window (D-03)
  })

  const [copiedIds, setCopiedIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('pq_copied_prompts') || '[]')) } catch { return new Set() }
  })
  const [copiedCaptionIds, setCopiedCaptionIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('pq_copied_captions') || '[]')) } catch { return new Set() }
  })
  const [viewPrompt, setViewPrompt] = useState(null)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterDate, setFilterDate] = useState('')
  const [filterPage, setFilterPage] = useState('')

  // D-09 #4: optimistic overrides map keyed by prompt id — `{[id]: {status: nextStatus}}`.
  const [pending, setPending] = useState({})
  const [inlineError, setInlineError] = useState('')

  // Get unique dates
  const uniqueDates = useMemo(() =>
    [...new Set((prompts ?? []).map(p => pbDateOnly(p.production_date)))].sort()
  , [prompts])

  // Unique pages used in prompts
  const usedPages = useMemo(() => {
    const ids = [...new Set((prompts ?? []).map(p => p.page_id).filter(Boolean))]
    return ids.map(id => ({ id, name: pages?.find(p => p.id === id)?.page_name || id })).sort((a, b) => a.name.localeCompare(b.name))
  }, [prompts, pages])

  // Filtered prompts
  const filtered = useMemo(() => {
    let result = prompts ?? []
    if (filterStatus) result = result.filter(p => p.status === filterStatus)
    if (filterDate) result = result.filter(p => pbDateOnly(p.production_date) === filterDate)
    if (filterPage) result = result.filter(p => p.page_id === filterPage)
    return result.slice().sort((a, b) => a.production_date.localeCompare(b.production_date))
  }, [prompts, filterStatus, filterDate, filterPage])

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
      total: list.length,
      generated: list.filter(p => effectiveStatus(p) === 'generated').length,
      video_ready: list.filter(p => effectiveStatus(p) === 'video_ready').length,
      posted: list.filter(p => effectiveStatus(p) === 'posted').length,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompts, pending])

  // Find next prompt to process (first non-posted, prefer generated over video_ready)
  const nextPrompt = useMemo(() =>
    (prompts ?? []).find(p => effectiveStatus(p) === 'generated') ||
    (prompts ?? []).find(p => effectiveStatus(p) === 'video_ready')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  , [prompts, pending])

  // ─── State guards (D-09 #1 + #2) — MUST come after all hooks ─────────────
  if (lPrompts) return <LoadingState label="Carregando prompts…" />
  if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />

  async function advanceStatus(id) {
    const prev = (prompts ?? []).find(p => p.id === id)
    if (!prev) return
    const currentStatus = pending[id]?.status ?? prev.status
    const nextStatus = currentStatus === 'generated' ? 'video_ready'
      : currentStatus === 'video_ready' ? 'posted' : 'posted'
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

  function copyAndAdvance(prompt) {
    copyToClipboard(prompt.final_prompt)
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

  function copyCaption(p) {
    const caption = extractCaption(p.final_prompt)
    if (!caption) return
    copyToClipboard(caption)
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

    // Horário do slot em minutos do dia, a partir de post_slot ("HH:MM#seq").
    const slotMinutes = (p) => {
      const [h, m] = (p.post_slot || '').split('#')[0].split(':').map(Number)
      return Number.isFinite(h) ? h * 60 + (m || 0) : Number.MAX_SAFE_INTEGER
    }

    // Cada página: marcador + prompts em ordem cronológica, numerados a partir de 1,
    // separados por '---'. A instrução do agente (EXPORT_INSTRUCTION) lidera cada bloco
    // de 5 prompts (prompt 1, 6, 11…) para facilitar copiar/colar no flow.
    const sections = sectionsByPage.map(({ pageId, prompts }) => {
      const pageName = pageId ? getPageName(pageId) : '(Sem página)'
      const marker = `${PAGE_MARKER_PREFIX} Página: ${pageName}`
      const ordered = prompts.slice().sort((a, b) => {
        const d = pbDateOnly(a.production_date).localeCompare(pbDateOnly(b.production_date))
        return d !== 0 ? d : slotMinutes(a) - slotMinutes(b)
      })
      const blocks = ordered.map((p, i) => {
        const slot = (p.post_slot || '').split('#')[0]
        const formatted = formatPromptForExport(p.final_prompt, i + 1, slot)
        return i % 5 === 0 ? `${EXPORT_INSTRUCTION}\n${formatted}` : formatted
      })
      return `${marker}\n${blocks.join('\n---\n')}`
    })

    return `${sections.join('\n')}\n`
  }

  // Nome do arquivo conforme o filtro de data ativo.
  function exportFilename(ext) {
    return `prompts-${filterDate || 'todos'}.${ext}`
  }

  // "DD/MM/YYYY HH:MM" a partir de production_date + post_slot ("HH:MM#seq").
  function formatDateTime(p) {
    const [y, m, day] = pbDateOnly(p.production_date).split('-')
    const date = `${day}/${m}/${y}`
    const time = (p.post_slot || '').split('#')[0]
    return time ? `${date} ${time}` : date
  }

  // Título curto: primeiras 4 palavras da legenda extraída.
  function captionTitle(p) {
    const caption = extractCaption(p.final_prompt) || ''
    return caption.split(/\s+/).filter(Boolean).slice(0, 4).join(' ')
  }

  // Export MD/JSON do conjunto filtrado ativo (página/data/status).
  function exportMd() {
    if (filtered.length === 0) return
    exportAsMarkdown(buildMarkdown(filtered), exportFilename('md'))
  }

  function exportJson() {
    if (filtered.length === 0) return
    const data = filtered.map(p => ({
      page: getPageName(p.page_id),
      title: captionTitle(p),
      caption: extractCaption(p.final_prompt) || '',
      datetime: formatDateTime(p),
    }))
    exportAsJson(JSON.stringify(data, null, 2), exportFilename('json'))
  }

  // D-09 #4 bulk variant — Promise.all of per-record updateItem; reconcile via refetch.
  async function markDayPosted(date) {
    const dayPrompts = (prompts ?? []).filter(p => pbDateOnly(p.production_date) === date && p.status !== 'posted')
    setInlineError('')
    try {
      await Promise.all(dayPrompts.map(p =>
        updateItem('generated_prompts', p.id, { status: 'posted', used_at: new Date().toISOString() })
      ))
      refetchPrompts()
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetchPrompts()  // reconcile partial successes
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

  // Empty state (after all guards passed; `prompts` is guaranteed to be an array here)
  if (prompts.length === 0) {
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
        <select
          className="select-field w-48 text-xs"
          value={filterDate}
          onChange={e => setFilterDate(e.target.value)}
        >
          <option value="">Todas as datas</option>
          {uniqueDates.map(d => (
            <option key={d} value={d}>{formatDateLabel(d)}</option>
          ))}
        </select>
        {(filterStatus || filterDate || filterPage) && (
          <button onClick={() => { setFilterStatus(''); setFilterDate(''); setFilterPage('') }} className="text-xs text-gray-500 hover:text-white">
            Limpar filtros
          </button>
        )}
        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-gray-500">{filtered.length} prompts</span>
          <button
            onClick={exportMd}
            disabled={filtered.length === 0}
            className="text-xs text-gray-400 hover:text-white flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Exportar o filtro atual em Markdown"
          >
            <Download className="w-3 h-3" /> Export MD
          </button>
          <button
            onClick={exportJson}
            disabled={filtered.length === 0}
            className="text-xs text-gray-400 hover:text-white flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Exportar o filtro atual em JSON"
          >
            <FileText className="w-3 h-3" /> Export JSON
          </button>
        </div>
      </div>

      {/* Inline error (D-09 #4 rollback surface) */}
      {inlineError && (
        <p className="text-brand-red text-sm mb-3">{inlineError}</p>
      )}

      {/* Queue by Date */}
      <div className="space-y-6">
        {groupedByDate.map(([date, dayPrompts]) => {
          const dayStats = {
            generated: dayPrompts.filter(p => effectiveStatus(p) === 'generated').length,
            video_ready: dayPrompts.filter(p => effectiveStatus(p) === 'video_ready').length,
            posted: dayPrompts.filter(p => effectiveStatus(p) === 'posted').length,
          }
          const allPosted = dayStats.posted === dayPrompts.length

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
                  {!allPosted && (
                    <button onClick={() => markDayPosted(date)} className="text-xs text-brand-green hover:underline flex items-center gap-1">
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

                  return (
                    <div key={p.id} className={`flex items-center gap-3 p-3 rounded-lg transition ${isNext ? 'bg-brand-primary/5 border border-brand-primary/30' : 'bg-dark-800 border border-dark-700'}`}>
                      {/* Status */}
                      <button
                        onClick={() => advanceStatus(p.id)}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium ${statusInfo.bg} ${statusInfo.color} hover:brightness-125 transition min-w-[110px]`}
                        title="Clique para avançar status"
                      >
                        <StatusIcon className="w-3.5 h-3.5" />
                        {statusInfo.label}
                        {displayStatus !== 'posted' && <ArrowRight className="w-3 h-3 ml-auto opacity-50" />}
                      </button>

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
                        {extractCaption(p.final_prompt) && (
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

      {/* View Modal */}
      {viewPrompt && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-3xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-bold">{getPageName(viewPrompt.page_id)}</h2>
                <span className="text-sm text-gray-500">{viewPrompt.production_date}</span>
              </div>
              <button onClick={() => setViewPrompt(null)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono bg-dark-900 rounded-lg p-4">
              {viewPrompt.final_prompt}
            </pre>
            <div className="flex gap-3 mt-4">
              <button onClick={() => copyAndAdvance(viewPrompt)} className="btn-primary flex items-center gap-2">
                <Copy className="w-4 h-4" /> Copiar Prompt
              </button>
              {extractCaption(viewPrompt.final_prompt) && (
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
