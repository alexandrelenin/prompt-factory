import { useState, useRef } from 'react'
import pb from '../lib/pb'
import { addItem, updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import { checkForbiddenWords } from '../lib/reviewerUtils'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import { buildPrompt, formatAiCaption, buildAgentInstructions, generateSlotPrompt, SLOT_DEFAULTS, deriveSlotBucket, sceneBucket, pickDefaultTechSpec, isNonSolo, isCompanionSpeech, poolsInPlay, capacityPool } from '../lib/promptEngine'
import { copyToClipboard, exportAsMarkdown } from '../lib/exportUtils'
import { pbDateOnly, formatDateOnly, addDays, datesInRange } from '../lib/dates'
import { planejarFatias } from '../lib/aiBatch'
import { Zap, Copy, Download, CheckCircle, RotateCw, Eye, X, Check, Globe, CalendarDays, Sparkles, Loader2, Scissors, ClipboardList } from 'lucide-react'

// Os helpers de data vivem em lib/dates.js desde 05/09: a versão local aqui
// chamava toISOString() direto e derrubava a TELA quando o input de data ficava
// vazio (RangeError em tempo de render). Os de lá devolvem ''/null em vez de lançar.
const formatDate = formatDateOnly
const getDatesInRange = datesInRange

export default function BulkGenerator() {
  const [generated, setGenerated] = useState([]) // { pageId, pageName, slot, prompt, promptData, status }
  const [generating, setGenerating] = useState(false)
  const [selectedPages, setSelectedPages] = useState([])
  const [viewPrompt, setViewPrompt] = useState(null)
  const [copiedAll, setCopiedAll] = useState(false)
  const [savedAll, setSavedAll] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [promptsPerPage, setPromptsPerPage] = useState(0) // 0 = usar daily_video_goal da página
  const [filterPersona, setFilterPersona] = useState('')
  const [dateMode, setDateMode] = useState('single') // single, week, range
  const [singleDate, setSingleDate] = useState(formatDate(new Date()))
  const [rangeStart, setRangeStart] = useState(formatDate(new Date()))
  const [rangeEnd, setRangeEnd] = useState(formatDate(addDays(new Date(), 6)))
  const [useAi, setUseAi] = useState(true)
  const [aiStatus, setAiStatus] = useState('')
  const [leanMode, setLeanMode] = useState(false)
  const [copiedInstr, setCopiedInstr] = useState(false)
  const [aiSessionSpeechIds, setAiSessionSpeechIds] = useState(new Set())
  const [poolGaps, setPoolGaps] = useState([])
  const [showPoolWarning, setShowPoolWarning] = useState(false)
  const [allowRepeat, setAllowRepeat] = useState(false)
  const [saveProgress, setSaveProgress] = useState('')
  // WR-02: slots pedidos mas não gerados (pool de cenários/falas insuficiente) — feedback ao usuário
  const [droppedSlots, setDroppedSlots] = useState(0)

  const poolWarningResolverRef = useRef(null)

  const API_URL = window.location.hostname === 'localhost'
    ? 'http://localhost:3050'
    : window.location.origin

  // 6 independent useCollection calls for dropdown/generation data
  const { data: pagesRaw, loading: lPages, error: ePages, refetch: refetchPages } = useCollection('pages')
  const { data: personasRaw, loading: lPersonas, error: ePersonas, refetch: refetchPersonas } = useCollection('personas')
  const { data: scenariosRaw, loading: lScenarios, error: eScenarios, refetch: refetchScenarios } = useCollection('scenarios')
  const { data: speechesRaw, loading: lSpeeches, error: eSpeeches, refetch: refetchSpeeches } = useCollection('speeches')
  const { data: outfitsRaw, loading: lOutfits, error: eOutfits, refetch: refetchOutfits } = useCollection('outfits')
  const { data: technicalSpecsRaw, loading: lTechSpecs, error: eTechSpecs, refetch: refetchTechSpecs } = useCollection('technical_specs')
  // 7th hook for deduplication in generateBulk — non-blocking (no loading guard)
  const { data: existingPromptsData } = useCollection('generated_prompts')
  const { data: slotsRaw } = useCollection('posting_slots')
  // Reviewer config — non-blocking; null = reviewer disabled (REVIEW-07 graceful degradation)
  const { data: reviewerConfigsRaw } = useCollection('ai_reviewer_config')
  const reviewerConfig = reviewerConfigsRaw?.[0] ?? null

  const allLoading = lPages || lPersonas || lScenarios || lSpeeches || lOutfits || lTechSpecs
  const anyError = ePages || ePersonas || eScenarios || eSpeeches || eOutfits || eTechSpecs

  const pages = (pagesRaw ?? []).filter(p => p.status === 'active')
  const personas = (personasRaw ?? []).filter(p => p.status === 'active')
  const scenarios = (scenariosRaw ?? []).filter(s => s.status === 'active')
  const speeches = (speechesRaw ?? []).filter(s => s.status === 'active')
  const outfits = (outfitsRaw ?? []).filter(o => o.status === 'active')
  const technicalSpecs = (technicalSpecsRaw ?? []).filter(t => t.status === 'active')
  const slots = (slotsRaw ?? []).filter(s => s.status === 'active').map(s => ({ slot: s.horario, label: s.label, intensities: s.intensities ?? [], categories: s.emotion_categories ?? [], formality: s.formality || null, slotBucket: deriveSlotBucket(s.horario, s.time_bucket) }))
  // Ordena os slots por horário (minutos do dia) — posting_slots vêm do PB em ordem
  // arbitrária; sem este sort a geração sai fora de ordem cronológica.
  const slotMinutes = (s) => { const [h, m] = String(s.slot || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : Number.MAX_SAFE_INTEGER }
  const effectiveSlots = (slots.length > 0 ? slots : SLOT_DEFAULTS).slice().sort((a, b) => slotMinutes(a) - slotMinutes(b))

  function handleRefetchAll() {
    refetchPages(); refetchPersonas(); refetchScenarios()
    refetchSpeeches(); refetchOutfits(); refetchTechSpecs()
  }

  function copyAgentInstructions() {
    // technical_spec é global; negative_rules são idênticas entre personas, mas
    // preferimos a da persona/página em foco se houver (em vez de personas[0] arbitrário).
    const focusPersona = filterPersona
      ? personas.find(p => p.id === filterPersona)
      : personas.find(p => p.id === (pages.find(pg => selectedPages.includes(pg.id)) || pages[0])?.persona_id)
      || personas[0]
    const text = buildAgentInstructions(pickDefaultTechSpec(technicalSpecs), focusPersona?.negative_rules)
    if (!text) return
    copyToClipboard(text)
    setCopiedInstr(true)
    setTimeout(() => setCopiedInstr(false), 3000)
  }

  if (allLoading) return <LoadingState label="Carregando gerador…" />
  if (anyError) return <ErrorState message={(anyError).message} onRetry={handleRefetchAll} />

  function togglePage(pageId) {
    setSelectedPages(prev =>
      prev.includes(pageId) ? prev.filter(id => id !== pageId) : [...prev, pageId]
    )
  }

  function selectAll() {
    const visible = filterPersona ? pages.filter(p => p.persona_id === filterPersona) : pages
    setSelectedPages(visible.map(p => p.id))
  }

  function deselectAll() {
    setSelectedPages([])
  }

  // Campo de data vazio/meio-digitado é estado NORMAL de <input type="date">.
  // Devolver [] (em vez de estourar) faz a tela mostrar "0 dia(s)" e o botão de
  // gerar ficar inerte, que é o comportamento certo enquanto não há data.
  function getTargetDates() {
    if (dateMode === 'single') return formatDateOnly(singleDate) ? [singleDate] : []
    if (dateMode === 'week') return getDatesInRange(singleDate, addDays(singleDate, 6))
    if (dateMode === 'range') return getDatesInRange(rangeStart, rangeEnd)
    return [formatDate(new Date())]
  }

  // PF-3C: rótulo PT-BR dos papéis de acompanhante no modal de pool. Papel novo sem
  // rótulo aqui aparece com o próprio valor (degrada, não quebra).
  const PAPEL_LABEL = { daughter: 'filha', mother: 'mãe' }

  // WR-03: accepts optional usedIdsSeed (Set of PB ids) for accurate eligibility check.
  // Falls back to s.use_count === 0 when seed is not available (e.g. PB fetch failed).
  function checkPool(pagesToGenerate, qty, usedIdsSeed = null) {
    const gaps = []
    for (const page of pagesToGenerate) {
      const persona = personas.find(p => p.id === page.persona_id)
      if (!persona) continue

      // Mirror engine speech pool: specific (archetype) + generic (!archetype) speeches
      // BOTH count toward eligibility — generics now top-up when the archetype-specific
      // ones are exhausted by dedup (mirrors generateSlotPrompt's pickLadder specific-first
      // then generic-top-up; see promptEngine.js poolSpeeches union).
      // PF-3 / PF-3C: existe mais de UM pool de fala (geral + um por papel de
      // acompanhante), e a capacidade real depende de quais cenários a página
      // consegue usar. Contar tudo junto inflava a capacidade (o aviso de pool baixo
      // não aparecia e a geração dropava slots em silêncio); contar só o pool geral
      // subconta (uma página com cena de mãe e falas de mãe frescas apareceria como
      // "0 de N" e abriria o modal de repetição à toa).
      // `capacityPool`/`poolsInPlay` moram no promptEngine e usam o MESMO
      // classificador do motor — preflight e geração têm que concordar (cópia local
      // divergente da regra foi, na PF-3, cinco achados do Codex).
      const matchScenarios = scenarios.filter(s => s.archetype === persona.archetype)
      const fallbackScenarios = scenarios.filter(s => !s.archetype)
      const poolScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
      const { companionRoles } = poolsInPlay(poolScenarios, technicalSpecs)

      const allActive = (speechesRaw ?? []).filter(s =>
        s.status === 'active' && s.language === page.language
      )
      const pool = capacityPool({
        speeches: allActive, scenarios: poolScenarios, technicalSpecs,
        archetype: persona.archetype,
      })

      // Eligible = speeches in the engine pool that have not been used yet.
      // Use fresh PB seed when available (same source of truth as the engine) to avoid
      // stale useCollection cache divergence causing false-positive/negative pool warnings.
      const eligible = usedIdsSeed !== null
        ? pool.filter(s => !usedIdsSeed.has(s.id))
        : pool.filter(s => s.use_count === 0)

      const needed = qty > 0 ? qty : (page.daily_video_goal || 5)
      if (eligible.length < needed) {
        // PF-3: quebrar por pool para o operador saber DE ONDE falta fala — o modal
        // dizia só um número agregado, e com vários pools isso vira adivinhação.
        // PF-3C: a quebra é por PAPEL (filha, mãe, …), não mais "geral × filha".
        gaps.push({
          pageName: page.page_name, available: eligible.length, needed,
          geral: eligible.filter(s => !isCompanionSpeech(s)).length,
          porPapel: companionRoles.map(role => ({
            role, count: eligible.filter(s => (s.speech_role || '').trim() === role).length,
          })),
          usaCompanion: companionRoles.length > 0,
        })
      }
    }
    return gaps
  }

  async function generateBulk() {
    setGenerating(true)
    setAiStatus('')
    setSaveProgress('')
    setAllowRepeat(false)
    setDroppedSlots(0)
    // WR-02: contador local de slots dropados nesta run (estado React é stale no closure async)
    let dropped = 0

    // Local var tracks modal result — avoids stale React state in async closure (SPK-01/SPK-03).
    let runAllowRepeat = false

    // WR-03: fetch used-ids seed ONCE here — before checkPool AND before generation loops.
    // This gives checkPool the same source of truth as the engine (fresh PB data), and
    // avoids a second redundant fetch later in the same function.
    let globalUsedSpeechIds = new Set()
    try {
      const usedPbSpeeches = await pb.collection('speeches').getFullList({
        filter: 'use_count > 0',
        fields: 'id',
        requestKey: 'seed-used-speeches',
      })
      globalUsedSpeechIds = new Set(usedPbSpeeches.map(s => s.id))
    } catch (_e) {
      // Non-fatal: dedup and pool check continue with empty set (falls back to use_count)
    }

    // Pool check before generation (D-05, SPK-03)
    const isPersonaOnlyCheck = filterPersona && selectedPages.length === 0
    if (!isPersonaOnlyCheck) {
      const pagesToCheck = selectedPages.length > 0
        ? pages.filter(p => selectedPages.includes(p.id))
        : pages
      const gaps = checkPool(pagesToCheck, promptsPerPage, globalUsedSpeechIds)
      if (gaps.length > 0) {
        setPoolGaps(gaps)
        setShowPoolWarning(true)
        const confirmed = await new Promise(resolve => { poolWarningResolverRef.current = resolve })
        setShowPoolWarning(false)
        if (confirmed === true) {
          runAllowRepeat = true
          setAllowRepeat(true) // keep UI state in sync
        }
      }
    }

    // runAllowRepeat is the authoritative value for this run (React state is stale in async closures)

    // If AI enabled, pre-generate fresh speeches
    let aiSpeeches = []
    // Tracks IDs saved in THIS run — declared outside the if block so it's accessible
    // after (WR-02: setAiSessionSpeechIds is async; currentAiIds must include this batch)
    let newAiIds = new Set()
    if (useAi) {
      try {
        const targetDates = getTargetDates()
        const isPersonaOnly = filterPersona && selectedPages.length === 0
        let totalNeeded
        if (isPersonaOnly) {
          totalNeeded = (promptsPerPage > 0 ? promptsPerPage : 5) * targetDates.length
        } else {
          const pgs = selectedPages.length === 0 ? pages : pages.filter(p => selectedPages.includes(p.id))
          totalNeeded = pgs.reduce((sum, p) => sum + (promptsPerPage > 0 ? promptsPerPage : (p.daily_video_goal || 5)), 0) * targetDates.length
        }

        // FATIAMENTO (05/09): o servidor recusa quantity > 100 com 400, e o 400 sai
        // ANTES do try/catch que loga — então o erro não aparecia em log nenhum, só
        // como "AI API error" na tela. Uma semana das 8 páginas pede 280 falas, e
        // batia direto na trava.
        //
        // O tamanho da fatia não é o teto de 100: o domínio passa por Cloudflare, que
        // corta a conexão com a origem em ~100s. O servidor gera em lotes internos de
        // 15 (~14s cada), então 100 de uma vez encosta no corte. 45 = 3 lotes ≈ 45s,
        // com folga.
        const existingTexts = speeches.map(s => s.speech_text)
        const geradas = []
        for (const pedir of planejarFatias(totalNeeded)) {
          setAiStatus(`Gerando falas com IA... ${geradas.length}/${totalNeeded}`)
          // as já geradas nesta run entram como "não repita" das fatias seguintes
          const evitar = [...existingTexts, ...geradas.map(s => s.speech_text)].slice(-80)
          const response = await fetch(`${API_URL}/api/generate-speeches`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + pb.authStore.token },
            body: JSON.stringify({ quantity: pedir, existingSpeeches: evitar })
          })
          if (!response.ok) {
            // Devolver o motivo real: "AI API error" mandou procurar erro em log que
            // nem existia, porque o 400 do teto nunca chega a ser logado.
            const motivo = await response.json().catch(() => null)
            throw new Error(`${response.status} ${motivo?.error || response.statusText || 'falha na API de falas'}`)
          }
          const parcial = await response.json()
          geradas.push(...(parcial.speeches ?? []))
        }
        const data = { speeches: geradas }

        // Save AI speeches to database via Promise.all parallel inserts
        // WR-03: código baseado em timestamp em vez de contar registros — evita colisão
        // quando dois bulks na mesma sessão veem o mesmo speechesRaw.length (refetch é async)
        const nextCode = `AI${Date.now()}`
        aiSpeeches = data.speeches.map((s, i) => ({
          speech_code: `${nextCode}-${i}`,
          speech_text: s.speech_text,
          language: 'Spanish',
          emotion_category: s.emotion_category,
          intensity_level: s.intensity_level,
          engagement_goal: s.engagement_goal,
          cta_type: s.cta_type || '',
          target_audience: 'Mujeres 40+',
          status: 'active',
        }))
        // Save AI speeches and capture IDs for session priority (D-08)
        const savedAiResults = await Promise.allSettled(aiSpeeches.map(s => addItem('speeches', s)))
        // CR-02: reatribui os ids do PB aos payloads locais — sem isso as falas IA
        // entram no pool com id undefined (dedup quebrado, speech_id ausente no save,
        // camada 0 D-08 inerte na run atual). Promise.allSettled preserva a ordem do array.
        savedAiResults.forEach((r, i) => { if (r.status === 'fulfilled') aiSpeeches[i].id = r.value.id })
        newAiIds = new Set(
          savedAiResults
            .filter(r => r.status === 'fulfilled')
            .map(r => r.value.id)
        )
        setAiSessionSpeechIds(prev => new Set([...prev, ...newAiIds]))
        refetchSpeeches()
        setAiStatus(`✅ ${aiSpeeches.length} falas novas geradas e salvas!`)
      } catch (err) {
        setAiStatus(`❌ Erro IA: ${err.message}. Usando falas existentes.`)
      }
    }
    // Re-fetch speeches (includes newly generated AI ones)
    // CR-02: só entram no pool as falas IA salvas com sucesso (com id do PB).
    const currentSpeeches = useAi && aiSpeeches.length > 0
      ? [...speeches, ...aiSpeeches.filter(s => s.id)]
      : speeches

    const results = []

    // globalUsedSpeechIds was fetched once at the top of generateBulk (WR-03: single fetch,
    // shared between checkPool and generation loops — no duplicate PB request).
    // Shared across ALL pages in this run (dedup cross-page, D-11)
    const usedSpeechIds = new Set(globalUsedSpeechIds)

    // WR-02: merge newAiIds (this run) with aiSessionSpeechIds (prior runs) locally —
    // React state update from setAiSessionSpeechIds above is async and not yet reflected
    // in aiSessionSpeechIds at this point in the same async function execution.
    const currentAiIds = newAiIds.size > 0
      ? new Set([...aiSessionSpeechIds, ...newAiIds])
      : aiSessionSpeechIds

    const existingPrompts = existingPromptsData ?? []
    const targetDates = getTargetDates()
    const isPersonaOnly = filterPersona && selectedPages.length === 0

    for (const targetDate of targetDates) {

      if (isPersonaOnly) {
        const persona = personas.find(p => p.id === filterPersona)
        if (!persona) continue

        // usedSpeechIds is the global Set seeded from PB (D-11) — shared across all slots
        const usedScenarioCount = {}
        const usedOutfitCount = {}
        let prevPair = null
        const qty = promptsPerPage > 0 ? promptsPerPage : 5
        const slotsToGenerate = Array.from({ length: qty }, (_, i) => {
          const base = effectiveSlots[i % effectiveSlots.length]
          return { ...base, slot: `${base.slot}#${i + 1}`, label: `Prompt ${i + 1}` }
        })

        let nonSoloCount = 0
        const TARGET_NON_SOLO_MIN = 1
        const TARGET_NON_SOLO_MAX = 2
        const totalSlots = slotsToGenerate.length

        for (let slotIdx = 0; slotIdx < slotsToGenerate.length; slotIdx++) {
          const slot = slotsToGenerate[slotIdx]
          const slotsRemaining = totalSlots - slotIdx
          const nonSoloPool = scenarios.filter(s => isNonSolo(s))
          const soloPool = scenarios.filter(s => !isNonSolo(s))
          const mustForceNonSolo = nonSoloCount < TARGET_NON_SOLO_MIN && slotsRemaining <= (TARGET_NON_SOLO_MIN - nonSoloCount)
          const mustForceSolo = nonSoloCount >= TARGET_NON_SOLO_MAX
          let scenariosForSlot = scenarios
          if (mustForceNonSolo && nonSoloPool.length > 0) scenariosForSlot = nonSoloPool
          else if (mustForceSolo) scenariosForSlot = soloPool.length > 0 ? soloPool : scenarios.filter(() => false)

          const slotParams = {
            persona,
            page: null,
            speeches: currentSpeeches,
            outfits,
            technicalSpecs,
            intensities: slot.intensities,
            usedSpeechIds,
            usedScenarioCount,
            leanMode,
            slotBucket: slot.slotBucket,
            emotionCategories: slot.categories,
            formality: slot.formality,
            usedOutfitCount,
            prevPair,
            aiSessionSpeechIds: currentAiIds,
            allowRepeat: runAllowRepeat,
          }
          let result = generateSlotPrompt({ ...slotParams, scenarios: scenariosForSlot })
          // WR-02: degradação graciosa — pool forçado vazio/incompatível com o archetype
          // não pode dropar o slot silenciosamente; retenta com o pool completo.
          if (!result && scenariosForSlot !== scenarios) {
            result = generateSlotPrompt({ ...slotParams, scenarios })
          }
          if (!result) { dropped++; continue }

          const { speech, scenario, outfit, techSpec, prompt: finalPrompt, caption: templateCaption } = result

          if (isNonSolo(scenario)) nonSoloCount++
          usedSpeechIds.add(speech.id)
          usedScenarioCount[scenario.id] = (usedScenarioCount[scenario.id] || 0) + 1
          usedOutfitCount[outfit.id] = (usedOutfitCount[outfit.id] || 0) + 1
          prevPair = { dressCode: outfit.dress_code, bucket: sceneBucket(scenario) }

          results.push({
            pageId: null,
            pageName: '(Sem página)',
            personaName: persona.persona_name,
            productionDate: targetDate,
            slot: slot.slot,
            slotLabel: slot.label,
            speech: speech.speech_text,
            speechCode: speech.speech_code,
            scenarioName: scenario.scenario_name,
            scenarioCode: scenario.scenario_code,
            outfitCode: outfit.outfit_code,
            intensity: speech.intensity_level,
            emotionCategory: speech.emotion_category,
            prompt: finalPrompt,
            caption: templateCaption,
            promptData: {
              page_id: null,
              persona_id: persona.id,
              scenario_id: scenario.id,
              speech_id: speech.id,
              outfit_id: outfit.id,
              technical_id: techSpec.id,
              final_prompt: finalPrompt,
              caption: templateCaption,
              production_date: targetDate,
              post_slot: slot.slot,
              status: 'generated',
              used_at: null,
              notes: '',
            },
            saved: false
          })
        }
        continue
      }

      const pagesToGenerate = selectedPages.length > 0
        ? pages.filter(p => selectedPages.includes(p.id))
        : pages

      for (const page of pagesToGenerate) {
        const persona = personas.find(p => p.id === page.persona_id)
        if (!persona) continue

        // usedSpeechIds is the global Set seeded from PB (D-11, D-04) — shared across ALL pages
        const usedScenarioCount = {}
        existingPrompts
          .filter(p => p.page_id === page.id && pbDateOnly(p.production_date) === targetDate)
          .forEach(p => { usedScenarioCount[p.scenario_id] = (usedScenarioCount[p.scenario_id] || 0) + 1 })
        // WR-04 (COH-05 cross-session): pré-popula usedOutfitCount com as roupas já
        // usadas hoje nesta página, espelhando usedScenarioCount, para que OUTFIT_DAILY_CAP
        // valha entre bulks do mesmo dia — não só dentro de uma única execução.
        const usedOutfitCount = {}
        existingPrompts
          .filter(p => p.page_id === page.id && pbDateOnly(p.production_date) === targetDate)
          .forEach(p => { usedOutfitCount[p.outfit_id] = (usedOutfitCount[p.outfit_id] || 0) + 1 })
        let prevPair = null

        const qty = promptsPerPage > 0 ? promptsPerPage : (page.daily_video_goal || 5)
        const slotsToGenerate = Array.from({ length: qty }, (_, i) => {
          const base = effectiveSlots[i % effectiveSlots.length]
          return { ...base, slot: `${base.slot}#${i + 1}`, label: `Prompt ${i + 1}` }
        })

        let nonSoloCount = 0
        const TARGET_NON_SOLO_MIN = 1
        const TARGET_NON_SOLO_MAX = 2
        const totalSlots = slotsToGenerate.length

        for (let slotIdx = 0; slotIdx < slotsToGenerate.length; slotIdx++) {
          const slot = slotsToGenerate[slotIdx]
          const slotsRemaining = totalSlots - slotIdx
          const nonSoloPool = scenarios.filter(s => isNonSolo(s))
          const soloPool = scenarios.filter(s => !isNonSolo(s))
          const mustForceNonSolo = nonSoloCount < TARGET_NON_SOLO_MIN && slotsRemaining <= (TARGET_NON_SOLO_MIN - nonSoloCount)
          const mustForceSolo = nonSoloCount >= TARGET_NON_SOLO_MAX
          let scenariosForSlot = scenarios
          if (mustForceNonSolo && nonSoloPool.length > 0) scenariosForSlot = nonSoloPool
          else if (mustForceSolo) scenariosForSlot = soloPool.length > 0 ? soloPool : scenarios.filter(() => false)

          const slotParams = {
            persona,
            page,
            speeches: currentSpeeches,
            outfits,
            technicalSpecs,
            intensities: slot.intensities,
            usedSpeechIds,
            usedScenarioCount,
            leanMode,
            slotBucket: slot.slotBucket,
            emotionCategories: slot.categories,
            formality: slot.formality,
            usedOutfitCount,
            prevPair,
            aiSessionSpeechIds: currentAiIds,
            allowRepeat: runAllowRepeat,
          }
          let result = generateSlotPrompt({ ...slotParams, scenarios: scenariosForSlot })
          // WR-02: degradação graciosa — pool forçado vazio/incompatível com o archetype
          // não pode dropar o slot silenciosamente; retenta com o pool completo.
          if (!result && scenariosForSlot !== scenarios) {
            result = generateSlotPrompt({ ...slotParams, scenarios })
          }
          if (!result) { dropped++; continue }

          const { speech, scenario, outfit, techSpec, prompt: finalPrompt, caption: templateCaption } = result

          if (isNonSolo(scenario)) nonSoloCount++
          usedSpeechIds.add(speech.id)
          usedScenarioCount[scenario.id] = (usedScenarioCount[scenario.id] || 0) + 1
          usedOutfitCount[outfit.id] = (usedOutfitCount[outfit.id] || 0) + 1
          prevPair = { dressCode: outfit.dress_code, bucket: sceneBucket(scenario) }

          results.push({
            pageId: page.id,
            pageName: page.page_name,
            personaName: persona.persona_name,
            productionDate: targetDate,
            slot: slot.slot,
            slotLabel: slot.label,
            speech: speech.speech_text,
            speechCode: speech.speech_code,
            scenarioName: scenario.scenario_name,
            scenarioCode: scenario.scenario_code,
            outfitCode: outfit.outfit_code,
            intensity: speech.intensity_level,
            emotionCategory: speech.emotion_category,
            prompt: finalPrompt,
            caption: templateCaption,
            promptData: {
              page_id: page.id,
              persona_id: persona.id,
              scenario_id: scenario.id,
              speech_id: speech.id,
              outfit_id: outfit.id,
              technical_id: techSpec.id,
              final_prompt: finalPrompt,
              caption: templateCaption,
              production_date: targetDate,
              post_slot: slot.slot,
              status: 'generated',
              used_at: null,
              notes: '',
            },
            saved: false
          })
        }
      }
    }

    // If AI enabled, generate unique captions
    if (useAi && results.length > 0) {
      try {
        setAiStatus(prev => prev + ' Gerando legendas IA...')
        const speechData = results.map(r => ({
          speech_text: r.speech,
          emotion_category: r.emotionCategory || 'conexão emocional'
        }))

        // Batch captions in groups of 20
        const CAPTION_BATCH = 20
        for (let i = 0; i < speechData.length; i += CAPTION_BATCH) {
          const batch = speechData.slice(i, i + CAPTION_BATCH)
          const response = await fetch(`${API_URL}/api/generate-captions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + pb.authStore.token },
            body: JSON.stringify({ speeches: batch })
          })
          if (response.ok) {
            const data = await response.json()
            data.captions.forEach((c, j) => {
              const idx = i + j
              // null = legenda descartada (pede ação, 08/10/2026) → fica a de template
              const formattedCaption = formatAiCaption(c)
              if (formattedCaption && idx < results.length) {
                results[idx].caption = formattedCaption
                results[idx].promptData.caption = formattedCaption
              }
            })
          }
        }
        setAiStatus('✅ Falas e legendas geradas com IA!')
      } catch (err) {
        setAiStatus(prev => prev + ' (legendas: erro, usando templates)')
      }
    }

    // WR-02: usuário pediu N prompts e recebeu menos — sinalizar em vez de falhar em silêncio.
    if (dropped > 0) {
      setDroppedSlots(dropped)
      setAiStatus(prev => `${prev ? prev + ' ' : ''}⚠️ ${dropped} prompt(s) não gerados — pool de cenários/falas insuficiente.`)
    }

    setGenerated(results)
    setGenerating(false)
    setSavedAll(false)
    setCopiedAll(false)
  }

  async function saveAll() {
    setSaveError('')
    setSubmitting(true)
    setSaveProgress('')
    const CHUNK = 10
    const toSave = generated.filter(g => !g.saved)
    let savedCount = 0, failedCount = 0
    // WR-04: agrega ocorrências por fala — com allowRepeat a mesma fala pode aparecer em
    // N prompts do run; N updates paralelos liam o mesmo use_count stale do cache e
    // colapsavam os incrementos em +1. Um único update por fala com base + ocorrências.
    const speechUseCounts = new Map() // speech_id -> nº de prompts salvos com essa fala
    try {
      for (let i = 0; i < toSave.length; i += CHUNK) {
        const batch = toSave.slice(i, i + CHUNK)
        const results = await Promise.allSettled(
          batch.map(g => {
            // D-06: forbidden-word check inline in save path (no LLM, no round-trip)
            // REVIEW-07: only enriches payload when reviewer is enabled and has words configured
            const payload = { ...g.promptData }
            if (reviewerConfig?.enabled && reviewerConfig?.forbidden_words?.length) {
              const textToCheck = [payload.final_prompt, payload.caption].filter(Boolean).join(' ')
              const hit = checkForbiddenWords(textToCheck, reviewerConfig.forbidden_words)
              if (hit) {
                payload.reviewer_pass = false
                payload.reviewer_reason = 'palavra proibida: ' + hit
              }
            }
            return addItem('generated_prompts', payload)
          })
        )
        for (let j = 0; j < results.length; j++) {
          const r = results[j]
          const g = batch[j]
          if (r.status === 'fulfilled') {
            savedCount++
            // D-03: marca uso apenas das falas cujos prompts foram salvos com sucesso
            if (g.promptData.speech_id) {
              speechUseCounts.set(g.promptData.speech_id, (speechUseCounts.get(g.promptData.speech_id) || 0) + 1)
            }
            setGenerated(prev => prev.map(item =>
              item === g ? { ...item, saved: true } : item
            ))
          } else {
            failedCount++
          }
        }
        setSaveProgress(`Salvando ${savedCount} de ${toSave.length}...`)
      }
      // WR-04: um update por fala com o total de ocorrências do run.
      // Nunca incluir owner no patch (gotcha PB — updateRule speeches rejeita owner)
      const nowIso = new Date().toISOString()
      for (const [speechId, occurrences] of speechUseCounts) {
        updateItem('speeches', speechId, {
          use_count: (speechesRaw?.find(s => s.id === speechId)?.use_count ?? 0) + occurrences,
          last_used_at: nowIso,
        }).catch(() => {}) // não-fatal: falha no tracking não interrompe o save
      }
      setSavedAll(savedCount > 0 && failedCount === 0)
      if (failedCount > 0) {
        setSaveError(`${savedCount} de ${toSave.length} salvos (${failedCount} falharam)`)
        setSaveProgress('')
      } else {
        setSaveProgress(`${savedCount} de ${toSave.length} salvos!`)
        setSaveError('')
      }
    } catch (err) {
      setSaveError(mapPbError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  function copyAll() {
    const allPrompts = generated.map(g => g.prompt).join('\n\n---\n\n')
    copyToClipboard(allPrompts)
    setCopiedAll(true)
    setTimeout(() => setCopiedAll(false), 3000)
  }

  function copyOne(item) {
    copyToClipboard(item.prompt)
  }

  function exportAll() {
    const allPrompts = generated.map(g => g.prompt).join('\n\n---\n\n')
    const today = new Date().toISOString().split('T')[0]
    exportAsMarkdown(allPrompts, `bulk-prompts-${today}.md`)
  }

  function exportByPage(pageId, pageName) {
    const pagePrompts = generated.filter(g => g.pageId === pageId).map(g => g.prompt).join('\n\n---\n\n')
    const today = new Date().toISOString().split('T')[0]
    exportAsMarkdown(pagePrompts, `prompts-${pageName.replace(/\s+/g, '-')}-${today}.md`)
  }

  // Group generated by date, then by page
  const uniqueDates = [...new Set(generated.map(g => g.productionDate))].sort()
  const groupedByDate = uniqueDates.map(date => {
    const dateItems = generated.filter(g => g.productionDate === date)
    const byPage = dateItems.reduce((acc, item) => {
      const key = item.pageId || 'no-page'
      if (!acc[key]) acc[key] = { pageName: item.pageName, personaName: item.personaName, items: [] }
      acc[key].items.push(item)
      return acc
    }, {})
    return { date, byPage, count: dateItems.length }
  })

  const totalGenerated = generated.length
  const totalDays = uniqueDates.length

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Bulk Generator</h1>
          <p className="text-gray-500 text-sm">Produção em massa — gere todos os prompts do dia de uma vez</p>
        </div>
      </div>

      {/* Page Selection */}
      {generated.length === 0 && (
        <div className="card mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-gray-400">Selecionar Páginas</h2>
            <div className="flex gap-2">
              <select
                className="select-field w-48 text-xs"
                value={filterPersona}
                onChange={e => setFilterPersona(e.target.value)}
              >
                <option value="">Todas as personas</option>
                {personas.map(p => <option key={p.id} value={p.id}>{p.persona_name}</option>)}
              </select>
              <button onClick={selectAll} className="text-xs text-brand-primary hover:underline">Selecionar Todas</button>
              <span className="text-dark-500">|</span>
              <button onClick={deselectAll} className="text-xs text-gray-500 hover:underline">Limpar</button>
            </div>
          </div>

          {pages.length === 0 ? (
            <p className="text-sm text-gray-500">Nenhuma página ativa. Cadastre páginas primeiro.</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
              {pages.filter(p => !filterPersona || p.persona_id === filterPersona).map(page => {
                const persona = personas.find(p => p.id === page.persona_id)
                const isSelected = selectedPages.includes(page.id)
                return (
                  <button
                    key={page.id}
                    onClick={() => togglePage(page.id)}
                    className={`p-3 rounded-lg border text-left transition ${
                      isSelected
                        ? 'border-brand-primary bg-brand-primary/10'
                        : 'border-dark-600 hover:border-dark-500'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <div className={`w-4 h-4 rounded border flex items-center justify-center ${
                        isSelected ? 'bg-brand-primary border-brand-primary' : 'border-dark-400'
                      }`}>
                        {isSelected && <Check className="w-3 h-3 text-white" />}
                      </div>
                      <span className="text-sm font-medium truncate">{page.page_name}</span>
                    </div>
                    <p className="text-xs text-gray-500 ml-6">{persona?.persona_name || '—'} · {page.daily_video_goal}v/dia</p>
                  </button>
                )
              })}
            </div>
          )}

          {/* Date Selector */}
          <div className="mt-4 pt-4 border-t border-dark-600">
            <div className="flex items-center gap-3 mb-3">
              <CalendarDays className="w-4 h-4 text-gray-400" />
              <label className="text-sm font-semibold text-gray-400">Data de Produção:</label>
              <div className="flex gap-1">
                {[
                  { value: 'single', label: 'Data Única' },
                  { value: 'week', label: 'Semana (7 dias)' },
                  { value: 'range', label: 'Intervalo' },
                ].map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => setDateMode(opt.value)}
                    className={`px-3 py-1 rounded text-xs font-medium transition ${
                      dateMode === opt.value
                        ? 'bg-brand-primary text-white'
                        : 'bg-dark-700 text-gray-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 mb-4">
              {dateMode === 'single' && (
                <input
                  type="date"
                  className="input-field w-44"
                  value={singleDate}
                  onChange={e => setSingleDate(e.target.value)}
                />
              )}
              {dateMode === 'week' && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">Início:</span>
                  <input
                    type="date"
                    className="input-field w-44"
                    value={singleDate}
                    onChange={e => setSingleDate(e.target.value)}
                  />
                  <span className="text-xs text-gray-400">→ {formatDate(addDays(singleDate, 6)) || '—'}</span>
                  <span className="text-xs text-brand-primary font-medium">(7 dias)</span>
                </div>
              )}
              {dateMode === 'range' && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">De:</span>
                  <input
                    type="date"
                    className="input-field w-44"
                    value={rangeStart}
                    onChange={e => setRangeStart(e.target.value)}
                  />
                  <span className="text-xs text-gray-500">Até:</span>
                  <input
                    type="date"
                    className="input-field w-44"
                    value={rangeEnd}
                    onChange={e => setRangeEnd(e.target.value)}
                  />
                  <span className="text-xs text-brand-primary font-medium">
                    ({getDatesInRange(rangeStart, rangeEnd).length} dias)
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Quantity + AI Toggle */}
          <div className="mt-4 pt-4 border-t border-dark-600">
            <div className="flex items-center gap-4 mb-4">
              <label className="text-sm text-gray-400">Prompts por página/dia:</label>
              <input
                type="number"
                min="1"
                max="50"
                className="input-field w-24 text-center"
                value={promptsPerPage || ''}
                placeholder="Auto"
                onChange={e => setPromptsPerPage(Number(e.target.value) || 0)}
              />
              <span className="text-xs text-gray-500">(vazio = usar meta da página)</span>

              <div className="ml-auto flex items-center gap-2">
                <button
                  onClick={copyAgentInstructions}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                    copiedInstr
                      ? 'bg-brand-green/10 border-brand-green/50 text-brand-green'
                      : 'bg-dark-700 border-dark-500 text-gray-400 hover:text-white'
                  }`}
                  title="Copiar technical + negative rules para colar uma vez nas Agent Instructions do projeto Flow"
                >
                  {copiedInstr ? <CheckCircle className="w-3.5 h-3.5" /> : <ClipboardList className="w-3.5 h-3.5" />}
                  {copiedInstr ? 'Copiado!' : 'Agent Instructions'}
                </button>
                <button
                  onClick={() => setLeanMode(!leanMode)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                    leanMode
                      ? 'bg-brand-primary/10 border-brand-primary/50 text-brand-primary'
                      : 'bg-dark-700 border-dark-500 text-gray-400 hover:text-white'
                  }`}
                  title="Prompt enxuto: remove technical + negative rules de cada prompt (use junto com as Agent Instructions no Flow)"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  {leanMode ? 'Enxuto ON' : 'Enxuto'}
                </button>
                <button
                  onClick={() => setUseAi(!useAi)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                    useAi
                      ? 'bg-brand-yellow/10 border-brand-yellow/50 text-brand-yellow'
                      : 'bg-dark-700 border-dark-500 text-gray-400 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {useAi ? 'IA Ativada' : 'Usar IA'}
                </button>
              </div>
            </div>

            {useAi && (
              <div className="mb-4 p-3 bg-brand-yellow/5 border border-brand-yellow/20 rounded-lg text-xs text-gray-400">
                <span className="text-brand-yellow font-medium">IA ativa:</span> Antes de gerar, o sistema vai criar falas novas com GPT-4o-mini e salvar no banco. Custo: ~$0.002 por 50 falas.
                {/* PF-3 §2.2 — limitação v1 declarada na UI, como o plano exige: as falas
                    criadas pela IA entram no pool geral (voz do protagonista) e não são
                    marcadas como fala da filha, então slots companion não as aproveitam. */}
                <div className="mt-2 pt-2 border-t border-brand-yellow/20">
                  <span className="text-brand-yellow font-medium">Slots companion (Daughter Selfie):</span> a IA não abastece esses slots — as falas geradas entram no pool do protagonista. Slots companion usam só as falas cadastradas na voz da filha.
                </div>
              </div>
            )}

            {leanMode && (
              <div className="mb-4 p-3 bg-brand-primary/5 border border-brand-primary/20 rounded-lg text-xs text-gray-400">
                <span className="text-brand-primary font-medium">Enxuto:</span> os prompts saem sem <span className="text-gray-300">technical_specifications</span> e <span className="text-gray-300">negative_rules</span>. Cole o conteúdo do botão <span className="text-gray-300">"Agent Instructions"</span> uma vez nas Agent Instructions do projeto no Flow.
              </div>
            )}

            {aiStatus && (
              <div className={`mb-4 p-3 rounded-lg text-xs ${aiStatus.includes('✅') ? 'bg-brand-green/10 text-brand-green' : aiStatus.includes('❌') ? 'bg-red-500/10 text-red-400' : 'bg-brand-primary/10 text-brand-primary'}`}>
                {aiStatus.includes('Gerando') && <Loader2 className="w-3 h-3 inline animate-spin mr-2" />}
                {aiStatus}
              </div>
            )}

            <div className="flex items-center justify-between">
            <p className="text-sm text-gray-400">
              {selectedPages.length === 0
                ? (filterPersona ? '1 persona selecionada (sem página)' : `Todas as ${pages.length} páginas`)
                : `${selectedPages.length} página(s) selecionada(s)`
              }
              {' · '}
              {getTargetDates().length} dia(s)
              {' · '}
              Total: <span className="text-brand-primary font-bold">
                {(() => {
                  const days = getTargetDates().length
                  const isPersonaOnly = filterPersona && selectedPages.length === 0
                  if (isPersonaOnly) return (promptsPerPage > 0 ? promptsPerPage : 5) * days
                  const pgs = selectedPages.length === 0 ? pages : pages.filter(p => selectedPages.includes(p.id))
                  return pgs.reduce((sum, p) => sum + (promptsPerPage > 0 ? promptsPerPage : (p.daily_video_goal || 5)), 0) * days
                })()} prompts
              </span>
            </p>
            <button
              onClick={generateBulk}
              disabled={generating || (pages.length === 0 && !filterPersona)}
              className="btn-primary flex items-center gap-2 px-6 py-2.5 text-base"
            >
              {generating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Zap className="w-5 h-5" />}
              {generating ? 'Gerando…' : 'Gerar Todos os Prompts'}
            </button>
          </div>
          </div>
        </div>
      )}

      {/* Results */}
      {generated.length > 0 && (
        <>
          {/* Summary Bar */}
          <div className="card mb-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="text-sm">
                <span className="text-gray-500">Gerados:</span>{' '}
                <span className="text-brand-primary font-bold">{totalGenerated} prompts</span>
                {' · '}
                <span className="text-gray-500">{totalDays} dia(s)</span>
              </div>
              {droppedSlots > 0 && (
                <span className="text-xs text-brand-yellow">
                  ⚠️ {droppedSlots} prompt(s) não gerados — pool de cenários/falas insuficiente
                </span>
              )}
              {savedAll && !saveProgress && (
                <span className="flex items-center gap-1 text-xs text-brand-green">
                  <CheckCircle className="w-3 h-3" /> Salvos no histórico
                </span>
              )}
              {submitting && saveProgress && (
                <span className="text-xs text-brand-primary font-medium">
                  {saveProgress} <Loader2 className="w-3 h-3 inline animate-spin ml-1" />
                </span>
              )}
              {!submitting && saveProgress && !saveError && (
                <span className="flex items-center gap-1 text-xs text-brand-green">
                  <CheckCircle className="w-3 h-3" /> {saveProgress}
                </span>
              )}
              {saveError && (
                <span className="text-xs text-brand-red">{saveError}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => { setGenerated([]); setSavedAll(false) }} className="btn-secondary flex items-center gap-2 text-sm">
                <RotateCw className="w-4 h-4" /> Refazer
              </button>
              <button onClick={copyAll} className={`flex items-center gap-2 text-sm ${copiedAll ? 'btn-success' : 'btn-secondary'}`}>
                {copiedAll ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedAll ? 'Copiados!' : 'Copiar Todos'}
              </button>
              <button onClick={exportAll} className="btn-secondary flex items-center gap-2 text-sm">
                <Download className="w-4 h-4" /> Export .md
              </button>
              {!savedAll && (
                <button onClick={saveAll} disabled={submitting} className="btn-primary flex items-center gap-2 text-sm">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                  {submitting ? 'Salvando…' : 'Salvar Todos'}
                </button>
              )}
            </div>
          </div>

          {/* Per-Date Results */}
          <div className="space-y-6">
            {groupedByDate.map(({ date, byPage, count }) => (
              <div key={date}>
                <div className="flex items-center gap-3 mb-3">
                  <CalendarDays className="w-4 h-4 text-brand-accent" />
                  <h2 className="text-lg font-bold">{new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}</h2>
                  <span className="text-xs px-2 py-0.5 bg-brand-accent/10 text-brand-accent rounded">{count} prompts</span>
                </div>

                <div className="space-y-4">
                  {Object.entries(byPage).map(([pageId, group]) => (
                    <div key={pageId} className="card">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <Globe className="w-4 h-4 text-brand-accent" />
                          <h3 className="font-semibold">{group.pageName}</h3>
                          <span className="text-xs text-gray-500">{group.personaName}</span>
                          <span className="text-xs px-2 py-0.5 bg-brand-primary/10 text-brand-primary rounded">
                            {group.items.length} prompts
                          </span>
                        </div>
                        <button onClick={() => exportByPage(pageId, group.pageName)} className="text-xs text-gray-400 hover:text-white flex items-center gap-1">
                          <Download className="w-3 h-3" /> Export
                        </button>
                      </div>

                      <div className="space-y-2">
                        {group.items.map((item, idx) => (
                          <div key={`${item.pageId}-${item.slot}-${idx}`} className="flex items-center gap-3 p-3 bg-dark-900 rounded-lg">
                            <span className="text-xs font-mono text-brand-yellow w-16">{item.slotLabel}</span>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-0.5">
                                <span className="text-xs px-1.5 py-0.5 bg-dark-600 rounded font-mono">{item.scenarioCode}</span>
                                <span className="text-xs px-1.5 py-0.5 bg-dark-600 rounded font-mono">{item.speechCode}</span>
                                {aiSessionSpeechIds.has(item.promptData?.speech_id) && !item.saved && (
                                  <span className="text-xs px-1 py-0 bg-brand-yellow/10 text-brand-yellow rounded font-mono ml-1">IA</span>
                                )}
                                <span className="text-xs px-1.5 py-0.5 bg-dark-600 rounded font-mono">{item.outfitCode}</span>
                                <span className={`text-xs font-bold ${
                                  item.intensity <= 1 ? 'text-brand-green' :
                                  item.intensity <= 2 ? 'text-brand-primary' :
                                  item.intensity <= 3 ? 'text-brand-yellow' : 'text-brand-orange'
                                }`}>Int.{item.intensity}</span>
                              </div>
                              <p className="text-sm text-gray-400 truncate">"{item.speech}"</p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button onClick={() => setViewPrompt(item)} className="p-1.5 hover:bg-dark-600 rounded text-gray-500 hover:text-white" title="Ver prompt">
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => copyOne(item)} className="p-1.5 hover:bg-dark-600 rounded text-gray-500 hover:text-white" title="Copiar">
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Pool Insufficient Warning Modal (SPK-03) */}
      {showPoolWarning && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Pool de falas insuficiente</h2>
              <button onClick={() => { poolWarningResolverRef.current?.(false); setShowPoolWarning(false) }}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <p className="text-sm text-gray-400 mb-3">Algumas páginas não têm falas únicas suficientes:</p>
            <div className="space-y-1 mb-4">
              {poolGaps.map(gap => (
                <div key={gap.pageName} className="py-1 border-b border-dark-700">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-300">{gap.pageName}</span>
                    <span className="text-brand-red font-medium">{gap.available} de {gap.needed}</span>
                  </div>
                  {gap.usaCompanion && (
                    <div className="text-xs text-gray-500 mt-0.5">
                      protagonista: {gap.geral}
                      {(gap.porPapel ?? []).map(p => ` · ${PAPEL_LABEL[p.role] ?? p.role} (companion): ${p.count}`)}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <p className="text-sm text-gray-300 mt-4 mb-4">Usar falas repetidas para completar? (menos usada primeiro)</p>
            <div className="flex gap-3">
              <button
                className="btn-secondary flex-1"
                onClick={() => { poolWarningResolverRef.current?.(false); setShowPoolWarning(false) }}
              >
                Gerar só com únicas
              </button>
              <button
                className="btn-primary flex-1"
                onClick={() => { poolWarningResolverRef.current?.(true); setShowPoolWarning(false) }}
              >
                Sim, repetir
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
                <h2 className="text-lg font-bold">{viewPrompt.pageName}</h2>
                <span className="text-sm text-brand-yellow">{viewPrompt.slot}</span>
                <span className="text-sm text-gray-500">{viewPrompt.scenarioName}</span>
              </div>
              <button onClick={() => setViewPrompt(null)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono bg-dark-900 rounded-lg p-4">
              {viewPrompt.prompt}
            </pre>
            {viewPrompt.caption && (
              <div className="mt-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-gray-400">Legenda</h3>
                  <button onClick={() => copyToClipboard(viewPrompt.caption)} className="p-1.5 hover:bg-dark-600 rounded text-gray-500 hover:text-white">
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono bg-dark-900 rounded-lg p-4 max-h-[200px] overflow-y-auto">
                  {viewPrompt.caption}
                </pre>
              </div>
            )}
            <div className="flex gap-3 mt-4">
              <button onClick={() => { copyOne(viewPrompt) }} className="btn-primary flex items-center gap-2">
                <Copy className="w-4 h-4" /> Copiar
              </button>
              <button onClick={() => {
                exportAsMarkdown(viewPrompt.prompt, `prompt-${viewPrompt.pageName}-${viewPrompt.slot}.md`)
              }} className="btn-secondary flex items-center gap-2">
                <Download className="w-4 h-4" /> Export .md
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
