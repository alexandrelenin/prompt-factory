import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import pb from '../lib/pb'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import { buildImagePrompt, generateImageSlotPrompt } from '../lib/imageEngine'
import { deriveSlotBucket } from '../lib/promptEngine'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import { copyToClipboard, exportAsJson, exportAsMarkdown } from '../lib/exportUtils'
import { pbDateOnly } from '../lib/dates'
import { Wand2, Copy, Save, CheckCircle, AlertTriangle, Loader2, FileText, Filter, Plus, Trash2, Power, PlayCircle } from 'lucide-react'

// Task 2.2 — tiny local date helpers for the Bulk section (start date + N days).
// Deliberately NOT imported from BulkGenerator.jsx (isolated feature — see task brief).
function bulkFormatDate(d) { return d.toISOString().split('T')[0] }
function bulkAddDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r }
function getBulkTargetDates(startDate, days) {
  const dates = []
  let current = new Date(startDate)
  const n = Math.max(1, Number(days) || 1)
  for (let i = 0; i < n; i++) {
    dates.push(bulkFormatDate(current))
    current = bulkAddDays(current, 1)
  }
  return dates
}

const TAB_LABELS = { lote: 'Lote', unico: 'Único', fila: 'Fila', slots: 'Slots' }

export default function ImageStudio() {
  const [selectedPageId, setSelectedPageId] = useState('')
  const [kind, setKind] = useState('photo')
  const [selectedScenarioId, setSelectedScenarioId] = useState('')
  const [selectedOutfitId, setSelectedOutfitId] = useState('')
  const [selectedGestureId, setSelectedGestureId] = useState('')
  const [selectedSpecId, setSelectedSpecId] = useState('')
  const [selectedSpeechId, setSelectedSpeechId] = useState('')
  const [generatedPrompt, setGeneratedPrompt] = useState('')
  const [generatedCaption, setGeneratedCaption] = useState('')
  const [alerts, setAlerts] = useState([])
  const [copied, setCopied] = useState(false)
  const [saved, setSaved] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // Task 1.4 — "Fila de imagem" filters (page + production_date), both optional.
  const [filterImgPageId, setFilterImgPageId] = useState('')
  const [filterImgDate, setFilterImgDate] = useState('')

  // Task 3.1 — "Fila de imagem" kind filter (photo/quote/todos).
  const [filterImgKind, setFilterImgKind] = useState('')

  // Task 2.2 — "Slots de imagem" CRUD form state.
  const [slotHorario, setSlotHorario] = useState('')
  const [slotLabel, setSlotLabel] = useState('')
  const [slotKind, setSlotKind] = useState('photo')
  const [slotFormality, setSlotFormality] = useState('')
  const [slotEmotionCategories, setSlotEmotionCategories] = useState('')
  const [slotIntensities, setSlotIntensities] = useState('')
  const [slotSubmitting, setSlotSubmitting] = useState(false)
  const [slotError, setSlotError] = useState('')

  // Task 2.2 — "Bulk" form state.
  const [bulkSelectedPageIds, setBulkSelectedPageIds] = useState([])
  const [bulkQty, setBulkQty] = useState(3)
  const [bulkStartDate, setBulkStartDate] = useState(new Date().toISOString().split('T')[0])
  const [bulkDays, setBulkDays] = useState(1)
  const [bulkRunning, setBulkRunning] = useState(false)
  const [bulkSummary, setBulkSummary] = useState(null) // { generated, dropped }
  const [bulkError, setBulkError] = useState('')

  // Fase 4 — backfill de cenas por IA (espelha o toggle de falas do BulkGenerator).
  const [useAiScenes, setUseAiScenes] = useState(false)
  const [aiScenesQty, setAiScenesQty] = useState(8)
  const [aiStatus, setAiStatus] = useState('')

  // Task: casca de abas — estado de aba (Lote/Único/Fila/Slots admin), com deep-link via ?tab=.
  const isAdmin = pb.authStore.record?.role === 'admin'
  const IMAGE_TABS = isAdmin ? ['lote', 'unico', 'fila', 'slots'] : ['lote', 'unico', 'fila']
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const activeTab = IMAGE_TABS.includes(rawTab) ? rawTab : 'lote'
  function selectTab(tab) {
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    setSearchParams(next, { replace: true })  // replace: troca de aba não polui o histórico
  }

  // API do backend (mesma resolução do BulkGenerator): dev → :3050, prod → origin.
  const API_URL = window.location.hostname === 'localhost'
    ? 'http://localhost:3050'
    : window.location.origin

  // 7 independent useCollection calls — mirrors PromptGenerator's pattern (D-02).
  // Plan 006 (bulk isolado): as cenas e roupas vêm dos pools ISOLADOS de imagem
  // (image_scenes / image_outfits), NÃO das coleções de vídeo (scenarios / outfits).
  // O motor (imageEngine) é genérico: consome os params scenarios/outfits sem saber a
  // origem, então basta apontar a fonte aqui — nenhuma mudança no motor nem no vídeo.
  // As vars seguem chamadas scenarios*/outfits* por serem o "pool de cena/roupa" que o
  // motor espera; o conteúdo é image-native (chest-up cozy, sem linguagem de vídeo/selfie).
  const { data: pagesRaw, loading: lPages, error: ePages, refetch: refetchPages } = useCollection('pages')
  const { data: personasRaw, loading: lPersonas, error: ePersonas, refetch: refetchPersonas } = useCollection('personas')
  const { data: scenariosRaw, loading: lScenarios, error: eScenarios, refetch: refetchScenarios } = useCollection('image_scenes')
  const { data: outfitsRaw, loading: lOutfits, error: eOutfits, refetch: refetchOutfits } = useCollection('image_outfits')
  const { data: gesturesRaw, loading: lGestures, error: eGestures, refetch: refetchGestures } = useCollection('image_gestures')
  const { data: specsRaw, loading: lSpecs, error: eSpecs, refetch: refetchSpecs } = useCollection('image_specs')
  const { data: speechesRaw, loading: lSpeeches, error: eSpeeches, refetch: refetchSpeeches } = useCollection('speeches')

  // Task 1.4 — "Fila de imagem" queue list. Owner-scoped by the collection's API rule.
  // NOTE: image_prompts has NO created/updated field — never sort by 'created' (400).
  const { data: imagePromptsRaw, refetch: refetchImagePrompts } = useCollection('image_prompts')

  // Task 2.2 — image_slots: shared CATALOG collection (admin-write, not owner-scoped).
  // Non-blocking like imagePromptsRaw above — not part of the allLoading/anyError guard.
  const { data: imageSlotsRaw, refetch: refetchImageSlots } = useCollection('image_slots')

  const allLoading = lPages || lPersonas || lScenarios || lOutfits || lGestures || lSpecs || lSpeeches
  const anyError = ePages || ePersonas || eScenarios || eOutfits || eGestures || eSpecs || eSpeeches

  const pages = (pagesRaw ?? []).filter(p => p.status === 'active')
  const personas = (personasRaw ?? []).filter(p => p.status === 'active')
  const scenarios = (scenariosRaw ?? []).filter(s => s.status === 'active')
  const outfits = (outfitsRaw ?? []).filter(o => o.status === 'active')
  const gestures = (gesturesRaw ?? []).filter(g => g.status === 'active')
  const specs = (specsRaw ?? []).filter(s => s.status === 'active')
  const speeches = (speechesRaw ?? []).filter(s => s.status === 'active')

  // Task 2.2 — image_slots: all (for CRUD list) + active-only sorted by horario (for bulk cycling).
  const imageSlots = imageSlotsRaw ?? []
  const slotMinutes = (s) => { const [h, m] = String(s.horario || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : Number.MAX_SAFE_INTEGER }
  const activeImageSlots = imageSlots.filter(s => s.status === 'active').slice().sort((a, b) => slotMinutes(a) - slotMinutes(b))

  function handleRefetchAll() {
    refetchPages(); refetchPersonas(); refetchScenarios()
    refetchOutfits(); refetchGestures(); refetchSpecs(); refetchSpeeches()
  }

  if (allLoading) return <LoadingState label="Carregando Image Studio…" />
  if (anyError) return <ErrorState message={(anyError).message} onRetry={handleRefetchAll} />

  const selectedPage = pages.find(p => p.id === selectedPageId)
  const persona = selectedPage ? personas.find(p => p.id === selectedPage.persona_id) : null

  // Catálogo compartilhado: filtra por archetype (mirrors PromptGenerator). Fallback para itens sem archetype.
  const matchScenarios = persona ? scenarios.filter(s => s.archetype === persona.archetype) : []
  const fallbackScenarios = persona ? scenarios.filter(s => !s.archetype) : []
  const filteredScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
  const matchOutfits = persona ? outfits.filter(o => o.archetype === persona.archetype) : []
  const fallbackOutfits = persona ? outfits.filter(o => !o.archetype) : []
  const filteredOutfits = matchOutfits.length > 0 ? matchOutfits : fallbackOutfits
  const filteredSpeeches = selectedPage ? speeches.filter(s => s.language === selectedPage.language) : speeches

  // Task 1.4 — "Fila de imagem": apply the optional page/date filters to both the
  // displayed list and the JSON export.
  // Task 3.1 — add kind filter.
  const imagePrompts = imagePromptsRaw ?? []
  const filteredImagePrompts = imagePrompts.filter(r => {
    if (filterImgPageId && r.page_id !== filterImgPageId) return false
    if (filterImgDate && pbDateOnly(r.production_date) !== filterImgDate) return false
    if (filterImgKind && r.image_kind !== filterImgKind) return false
    return true
  })

  function handleGenerate() {
    // Validate base selections: page, gesture, spec are required
    if (!selectedPageId || !selectedGestureId || !selectedSpecId) {
      setAlerts([{ type: 'error', message: 'Selecione página, gesto e spec antes de gerar' }])
      return
    }

    const scenario = scenarios.find(s => s.id === selectedScenarioId)
    const outfit = outfits.find(o => o.id === selectedOutfitId)
    const gesture = gestures.find(g => g.id === selectedGestureId)
    const imageSpec = specs.find(s => s.id === selectedSpecId)
    const speech = speeches.find(s => s.id === selectedSpeechId)

    if (kind === 'quote' && !speech) {
      setAlerts([{ type: 'error', message: 'Selecione uma fala para o modo quote' }])
      return
    }

    if (!persona) {
      setAlerts([{ type: 'error', message: 'Página sem persona ativa' }])
      return
    }

    const { prompt, caption } = buildImagePrompt({
      persona,
      scenario,
      outfit,
      gesture,
      imageSpec,
      speech: kind === 'quote' ? speech : null,
      kind,
    })
    setGeneratedPrompt(prompt)
    setGeneratedCaption(caption)
    setAlerts([])
    setSaved(false)
    setCopied(false)
  }

  function handleCopy() {
    copyToClipboard(generatedPrompt)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleSave() {
    if (saved) return
    setError('')
    setSubmitting(true)
    try {
      const scenario = scenarios.find(s => s.id === selectedScenarioId)
      const code = 'IMG-' + (persona?.persona_id || 'P') + '-' + Date.now().toString(36)
      const title = `${persona?.persona_name || ''} | ${scenario?.scenario_name || ''} (${kind})`
      const payload = {
        code,
        title,
        page_id: selectedPageId,
        persona_code: persona?.persona_id || '',
        image_kind: kind,
        prompt: generatedPrompt,
        caption: generatedCaption,
        gesture_id: selectedGestureId || '',
        outfit_id: selectedOutfitId || '',
        scenario_id: selectedScenarioId || '',
        spec_id: selectedSpecId || '',
        production_date: new Date().toISOString().split('T')[0],
        status: 'generated',
      }
      await pb.collection('image_prompts').create({ ...payload, owner: pb.authStore.record.id }, { requestKey: null })
      setSaved(true)
    } catch (err) {
      setError(mapPbError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  // Task 1.4 — JSON-imagem: exports the (filtered) queue, one object per prompt.
  function handleExportImageJson() {
    if (filteredImagePrompts.length === 0) return
    const rows = filteredImagePrompts.map(r => ({
      code: r.code,
      title: r.title,
      page: pages.find(p => p.id === r.page_id)?.page_name || r.page_id,
      persona: r.persona_code,
      kind: r.image_kind,
      prompt: r.prompt,
      caption: r.caption,
      production_date: r.production_date,
    }))
    exportAsJson(JSON.stringify(rows, null, 2), 'image-prompts-' + new Date().toISOString().split('T')[0] + '.json')
  }

  // Task 3.1 — MD-imagem: exports the (filtered) queue as a single pasteable markdown document.
  function handleExportImageMd() {
    if (filteredImagePrompts.length === 0) return
    const blocks = filteredImagePrompts.map(r =>
      r.prompt + '\n\n**Legenda:** ' + r.caption
    )
    const content = blocks.join('\n\n---\n\n')
    exportAsMarkdown(content, 'image-prompts-' + new Date().toISOString().split('T')[0] + '.md')
  }

  // Task 2.2 — "Slots de imagem" CRUD.
  async function handleCreateSlot() {
    setSlotError('')
    if (!slotHorario.trim() || !slotLabel.trim()) {
      setSlotError('Preencha horário e label')
      return
    }
    setSlotSubmitting(true)
    try {
      const payload = {
        horario: slotHorario.trim(),
        label: slotLabel.trim(),
        image_kind: slotKind,
        formality: slotFormality.trim(),
        status: 'active',
      }
      if (slotKind === 'quote') {
        payload.emotion_categories = slotEmotionCategories
          .split(',').map(s => s.trim()).filter(Boolean)
        payload.intensities = slotIntensities
          .split(',').map(s => Number(s.trim())).filter(n => Number.isFinite(n))
      }
      await addItem('image_slots', payload)
      setSlotHorario('')
      setSlotLabel('')
      setSlotFormality('')
      setSlotEmotionCategories('')
      setSlotIntensities('')
      refetchImageSlots()
    } catch (err) {
      setSlotError(mapPbError(err).message)
    } finally {
      setSlotSubmitting(false)
    }
  }

  async function handleDeleteSlot(id) {
    setSlotError('')
    try {
      await deleteItem('image_slots', id)
      refetchImageSlots()
    } catch (err) {
      setSlotError(mapPbError(err).message)
    }
  }

  async function handleToggleSlotStatus(slot) {
    setSlotError('')
    try {
      await updateItem('image_slots', slot.id, { status: slot.status === 'active' ? 'inactive' : 'active' })
      refetchImageSlots()
    } catch (err) {
      setSlotError(mapPbError(err).message)
    }
  }

  // Task 3.2 — Mark image prompt as used (status: generated → posted)
  async function handleMarkUsed(id) {
    setError('')
    try {
      await updateItem('image_prompts', id, { status: 'posted' })
      refetchImagePrompts()
    } catch (err) {
      setError(mapPbError(err).message)
    }
  }

  // Task 2.2 — "Bulk" page multi-select.
  function toggleBulkPage(pageId) {
    setBulkSelectedPageIds(prev =>
      prev.includes(pageId) ? prev.filter(id => id !== pageId) : [...prev, pageId]
    )
  }

  // Task 2.2 — Bulk generator: for each selected page → for each target date (usedScenarioCount
  // RESET per date) → cycle active image_slots (sorted by horario) → generateImageSlotPrompt →
  // save to image_prompts (owner-injected, same shape as handleSave). Mirrors BulkGenerator.jsx's
  // per-page/per-date/per-slot loop in NEW, much simpler code (no AI, no dedup ladder, no techSpec).
  async function handleRunBulk() {
    setBulkError('')
    setBulkSummary(null)

    if (activeImageSlots.length === 0) {
      setBulkError('Nenhum slot de imagem ativo — cadastre ao menos um slot antes de gerar o lote.')
      return
    }
    if (bulkSelectedPageIds.length === 0) {
      setBulkError('Selecione ao menos uma página')
      return
    }

    setBulkRunning(true)
    setAiStatus('')

    // Fase 4 — backfill OPCIONAL de cenas por IA (espelha BulkGenerator falas).
    // Enriquece o pool de cenas ANTES do loop; se a IA falhar, segue com as existentes.
    let currentScenarios = scenarios
    if (useAiScenes) {
      setAiStatus(`Gerando ${aiScenesQty} cenas novas com IA…`)
      try {
        const existingDescs = scenarios.map(s => s.scenario_description).filter(Boolean).slice(-60)
        const resp = await fetch(`${API_URL}/api/generate-image-scenes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + pb.authStore.token },
          body: JSON.stringify({ quantity: aiScenesQty, existingScenes: existingDescs }),
        })
        if (!resp.ok) throw new Error('API IA respondeu ' + resp.status)
        const data = await resp.json()
        const aiScenes = (data.scenes || []).map(s => ({
          scenario_name: s.scenario_name,
          scenario_description: s.scenario_description,
          time_of_day: s.time_of_day,
          archetype: '',
          status: 'active',
        }))
        // Salva no catálogo image_scenes (write=admin) e reatribui os ids do PB —
        // sem id, a cena entraria no pool com id undefined (dedup por id quebrado).
        const saved = await Promise.allSettled(aiScenes.map(s => addItem('image_scenes', s)))
        saved.forEach((r, i) => { if (r.status === 'fulfilled') aiScenes[i].id = r.value.id })
        const savedScenes = aiScenes.filter(s => s.id)
        currentScenarios = [...scenarios, ...savedScenes]
        refetchScenarios()
        setAiStatus(`✅ ${savedScenes.length} cenas novas geradas e salvas!`)
      } catch (err) {
        setAiStatus(`❌ Erro IA: ${err.message}. Usando cenas existentes.`)
      }
    }

    let selectionCount = 0
    let droppedCount = 0
    const saves = []
    const runId = Date.now().toString(36)
    const targetDates = getBulkTargetDates(bulkStartDate, bulkDays)
    const selectedPages = pages.filter(p => bulkSelectedPageIds.includes(p.id))

    for (const page of selectedPages) {
      const persona = personas.find(p => p.id === page.persona_id)
      if (!persona) continue

      for (const targetDate of targetDates) {
        const usedScenarioCount = {} // RESET per date

        for (let i = 0; i < bulkQty; i++) {
          const slot = activeImageSlots[i % activeImageSlots.length]
          const result = generateImageSlotPrompt({
            persona,
            page,
            scenarios: currentScenarios,
            outfits,
            gestures,
            imageSpecs: specs,
            speeches,
            kind: slot.image_kind,
            formality: slot.formality || null,
            emotionCategories: slot.emotion_categories ?? [],
            intensities: slot.intensities ?? [],
            usedScenarioCount,
            slotBucket: deriveSlotBucket(slot.horario),
          })

          if (!result) { droppedCount++; continue }

          usedScenarioCount[result.scenario.id] = (usedScenarioCount[result.scenario.id] || 0) + 1
          selectionCount++

          const code = 'IMG-' + (persona.persona_id || 'P') + '-' + runId + '-' + selectionCount
          const title = `${persona.persona_name || ''} | ${result.scenario?.scenario_name || ''} (${slot.image_kind})`
          const payload = {
            code,
            title,
            page_id: page.id,
            persona_code: persona.persona_id || '',
            image_kind: slot.image_kind,
            prompt: result.prompt,
            caption: result.caption,
            gesture_id: result.gesture?.id || '',
            outfit_id: result.outfit?.id || '',
            scenario_id: result.scenario?.id || '',
            spec_id: result.imageSpec?.id || '',
            production_date: targetDate,
            status: 'generated',
          }
          saves.push(
            pb.collection('image_prompts').create({ ...payload, owner: pb.authStore.record.id }, { requestKey: null })
          )
        }
      }
    }

    const settled = await Promise.allSettled(saves)
    const saved = settled.filter(r => r.status === 'fulfilled').length
    const failed = settled.filter(r => r.status === 'rejected').length

    setBulkSummary({ generated: saved, dropped: droppedCount, failed })
    setBulkRunning(false)
    refetchImagePrompts()
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Image Studio</h1>
          <p className="text-gray-500 text-sm">Gere um prompt de imagem (photo ou quote) e salve na fila</p>
        </div>
      </div>

      {/* Alerts */}
      {alerts.length > 0 && (
        <div className="mb-4 space-y-2">
          {alerts.map((alert, i) => (
            <div key={i} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm ${
              alert.type === 'error' ? 'bg-brand-red/10 text-brand-red' :
              alert.type === 'success' ? 'bg-brand-green/10 text-brand-green' :
              'bg-brand-primary/10 text-brand-primary'
            }`}>
              {alert.type === 'error' && <AlertTriangle className="w-4 h-4" />}
              {alert.type === 'success' && <CheckCircle className="w-4 h-4" />}
              {alert.message}
            </div>
          ))}
        </div>
      )}

      {/* Inline error */}
      {error && (
        <div className="mb-4 px-4 py-2 rounded-lg text-sm bg-brand-red/10 text-brand-red flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          {error}
        </div>
      )}

      {/* Barra de abas */}
      <div className="flex gap-1 mb-6 border-b border-dark-700 overflow-x-auto">
        {IMAGE_TABS.map(tab => (
          <button
            key={tab}
            type="button"
            onClick={() => selectTab(tab)}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 transition ${
              activeTab === tab
                ? 'border-brand-primary text-white'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            {TAB_LABELS[tab]}
          </button>
        ))}
      </div>

      {activeTab === 'unico' && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Selection Panel */}
        <div className="space-y-4">
          {/* Page */}
          <div className="card">
            <label className="label">1. Página</label>
            <select className="select-field" value={selectedPageId} onChange={e => { setSelectedPageId(e.target.value); setSelectedScenarioId(''); setSelectedOutfitId('') }}>
              <option value="">Selecionar página...</option>
              {pages.map(p => <option key={p.id} value={p.id}>{p.page_name} — {p.language}</option>)}
            </select>
            {persona && (
              <p className="mt-2 text-xs text-brand-primary">Persona: {persona.persona_name} ({persona.persona_id})</p>
            )}
          </div>

          {/* Kind */}
          <div className="card">
            <label className="label">2. Tipo</label>
            <select className="select-field" value={kind} onChange={e => setKind(e.target.value)}>
              <option value="photo">Photo</option>
              <option value="quote">Quote</option>
            </select>
          </div>

          {/* Scenario */}
          <div className="card">
            <label className="label">3. Cenário</label>
            <select className="select-field" value={selectedScenarioId} onChange={e => setSelectedScenarioId(e.target.value)} disabled={!persona}>
              <option value="">Selecionar cenário...</option>
              {filteredScenarios.map(s => <option key={s.id} value={s.id}>{s.scenario_code ? `[${s.scenario_code}] ` : ''}{s.scenario_name}</option>)}
            </select>
          </div>

          {/* Outfit */}
          <div className="card">
            <label className="label">4. Roupa</label>
            <select className="select-field" value={selectedOutfitId} onChange={e => setSelectedOutfitId(e.target.value)} disabled={!persona}>
              <option value="">Selecionar roupa...</option>
              {filteredOutfits.map(o => <option key={o.id} value={o.id}>[{o.outfit_code}] {o.outfit_description.substring(0, 60)}...</option>)}
            </select>
          </div>

          {/* Gesture */}
          <div className="card">
            <label className="label">5. Gesto</label>
            <select className="select-field" value={selectedGestureId} onChange={e => setSelectedGestureId(e.target.value)}>
              <option value="">Selecionar gesto...</option>
              {gestures.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>

          {/* Image Spec */}
          <div className="card">
            <label className="label">6. Spec de Imagem</label>
            <select className="select-field" value={selectedSpecId} onChange={e => setSelectedSpecId(e.target.value)}>
              <option value="">Selecionar spec...</option>
              {specs.map(s => <option key={s.id} value={s.id}>{s.name} ({s.aspect_ratio})</option>)}
            </select>
          </div>

          {/* Speech — only in quote mode */}
          {kind === 'quote' && (
            <div className="card">
              <label className="label">7. Fala</label>
              <select className="select-field" value={selectedSpeechId} onChange={e => setSelectedSpeechId(e.target.value)}>
                <option value="">Selecionar fala...</option>
                {filteredSpeeches.map(s => (
                  <option key={s.id} value={s.id}>[{s.speech_code}] {s.speech_text.substring(0, 60)}... (Int: {s.intensity_level})</option>
                ))}
              </select>
            </div>
          )}

          {/* Generate Button */}
          <button onClick={handleGenerate} className="btn-primary w-full flex items-center justify-center gap-2 py-3 text-base">
            <Wand2 className="w-5 h-5" />
            Gerar
          </button>
        </div>

        {/* Output Panel */}
        <div className="space-y-4">
          {/* Prompt field */}
          <div className="card min-h-[200px]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-400">Prompt Gerado</h3>
              {generatedPrompt && (
                <div className="flex items-center gap-2">
                  <button onClick={handleCopy} className={`p-2 rounded-lg transition ${copied ? 'bg-brand-green/10 text-brand-green' : 'hover:bg-dark-600 text-gray-400'}`} title="Copiar prompt">
                    {copied ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <button onClick={handleSave} disabled={submitting} className={`p-2 rounded-lg transition ${saved ? 'bg-brand-green/10 text-brand-green' : 'hover:bg-dark-600 text-gray-400'}`} title="Salvar na fila">
                    {saved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  </button>
                </div>
              )}
            </div>

            {generatedPrompt ? (
              <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono leading-relaxed bg-dark-900 rounded-lg p-4 max-h-[400px] overflow-y-auto">
                {generatedPrompt}
              </pre>
            ) : (
              <div className="flex items-center justify-center h-[200px] text-gray-600">
                <p className="text-center">
                  Selecione os componentes e clique em<br />"Gerar"
                </p>
              </div>
            )}
          </div>

          {/* Caption field — only shown when prompt was generated */}
          {generatedPrompt && (
            <div className="card">
              <h3 className="text-sm font-semibold text-gray-400 mb-3">Legenda</h3>
              <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono leading-relaxed bg-dark-900 rounded-lg p-4 max-h-[200px] overflow-y-auto">
                {generatedCaption || <span className="text-gray-600 italic">Legenda aparecerá aqui...</span>}
              </pre>
            </div>
          )}

          {/* Action buttons */}
          {generatedPrompt && (
            <div className="flex gap-3">
              <button onClick={handleCopy} className="btn-primary flex-1 flex items-center justify-center gap-2">
                <Copy className="w-4 h-4" />
                {copied ? 'Copiado!' : 'Copiar'}
              </button>
              <button onClick={handleSave} disabled={submitting} className="btn-secondary flex-1 flex items-center justify-center gap-2">
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Salvando…
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    {saved ? 'Salvo!' : 'Salvar na fila'}
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
      )}

      {activeTab === 'lote' && (
      <div className="card mt-6">
        {/* Bulk (imagem) — feature primária: gera um lote de image_prompts a partir dos slots ativos */}
        <h3 className="text-base font-semibold text-white mb-1">Gerar em lote (imagem)</h3>
        <p className="text-xs text-gray-500 mb-4">Cria vários prompts de uma vez a partir dos slots ativos. Selecione as páginas e clique em "Gerar lote".</p>

        {bulkError && (
          <div className="mb-4 px-4 py-2 rounded-lg text-sm bg-brand-red/10 text-brand-red flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            {bulkError}
          </div>
        )}

        {activeImageSlots.length === 0 && (
          <p className="mb-4 text-sm text-brand-yellow">
            Nenhum slot de imagem ativo — {isAdmin
              ? 'cadastre ao menos um na aba "Slots"'
              : 'peça a um admin para cadastrar um slot'} antes de gerar um lote.
          </p>
        )}

        <div className="mb-4">
          <label className="label mb-2 block">Páginas</label>
          {pages.length === 0 ? (
            <p className="text-sm text-gray-500">Nenhuma página ativa.</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
              {pages.map(page => {
                const isSelected = bulkSelectedPageIds.includes(page.id)
                return (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => toggleBulkPage(page.id)}
                    className={`p-2 rounded-lg border text-left text-xs transition ${
                      isSelected ? 'border-brand-primary bg-brand-primary/10 text-white' : 'border-dark-600 text-gray-400 hover:border-dark-500'
                    }`}
                  >
                    {page.page_name}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="label">Qtd por dia/página</label>
            <input
              type="number"
              min="1"
              max="20"
              className="input-field"
              value={bulkQty}
              onChange={e => setBulkQty(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>
          <div>
            <label className="label">Data inicial</label>
            <input type="date" className="input-field" value={bulkStartDate} onChange={e => setBulkStartDate(e.target.value)} />
          </div>
          <div>
            <label className="label">Nº de dias</label>
            <input
              type="number"
              min="1"
              max="31"
              className="input-field"
              value={bulkDays}
              onChange={e => setBulkDays(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>
        </div>

        {/* Fase 4 — backfill de cenas por IA (opcional, antes de gerar o lote) */}
        <div className="mb-4 p-3 rounded-lg border border-dark-600 bg-dark-800/50">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-gray-300 font-medium">Cenas novas por IA</p>
              <p className="text-xs text-gray-500 mt-1">
                Antes de gerar, cria cenas image-native novas (GPT-4o-mini) e salva no catálogo. ~$0,002 por 8 cenas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUseAiScenes(v => !v)}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition ${
                useAiScenes ? 'bg-brand-yellow/15 text-brand-yellow border border-brand-yellow/40' : 'bg-dark-700 text-gray-400 border border-dark-600'
              }`}
            >
              {useAiScenes ? 'IA ativada' : 'Usar IA'}
            </button>
          </div>
          {useAiScenes && (
            <div className="mt-3 flex items-center gap-3">
              <label className="label mb-0 text-xs">Qtd de cenas novas</label>
              <input
                type="number" min="1" max="20"
                className="input-field w-24"
                value={aiScenesQty}
                onChange={e => setAiScenesQty(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
              />
            </div>
          )}
          {aiStatus && <p className="mt-2 text-xs text-gray-300">{aiStatus}</p>}
        </div>

        <button
          onClick={handleRunBulk}
          disabled={bulkRunning || activeImageSlots.length === 0}
          className="btn-primary flex items-center gap-2"
        >
          {bulkRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlayCircle className="w-4 h-4" />}
          {bulkRunning ? 'Gerando…' : 'Gerar lote'}
        </button>

        {bulkSummary && (
          <p className="mt-4 text-sm text-gray-300">
            <span className="text-brand-green font-medium">{bulkSummary.generated} gerados</span>
            {', '}
            <span className="text-brand-yellow font-medium">{bulkSummary.dropped} pulados (pool insuficiente)</span>
            {bulkSummary.failed > 0 && (
              <>
                {', '}
                <span className="text-brand-red font-medium">{bulkSummary.failed} falharam ao salvar</span>
              </>
            )}
          </p>
        )}
      </div>
      )}

      {activeTab === 'fila' && (
      <div className="card mt-6">
        {/* Task 1.4 — Fila de imagem: lista + filtro (página/data) + export JSON-imagem */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-400">Fila de imagem</h3>
            {filteredImagePrompts.length > 0 && (
              <p className="text-xs text-gray-500 mt-1">
                {filteredImagePrompts.filter(r => r.status === 'generated').length} gerados · {filteredImagePrompts.filter(r => r.status === 'posted').length} postados
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <select
              className="select-field text-xs w-48"
              value={filterImgPageId}
              onChange={e => setFilterImgPageId(e.target.value)}
            >
              <option value="">Todas as páginas</option>
              {pages.map(p => <option key={p.id} value={p.id}>{p.page_name}</option>)}
            </select>
            <input
              type="date"
              className="select-field text-xs"
              value={filterImgDate}
              onChange={e => setFilterImgDate(e.target.value)}
            />
            <select
              className="select-field text-xs w-32"
              value={filterImgKind}
              onChange={e => setFilterImgKind(e.target.value)}
            >
              <option value="">Todos</option>
              <option value="photo">Photo</option>
              <option value="quote">Quote</option>
            </select>
            {(filterImgPageId || filterImgDate || filterImgKind) && (
              <button onClick={() => { setFilterImgPageId(''); setFilterImgDate(''); setFilterImgKind('') }} className="text-xs text-gray-500 hover:text-white">
                Limpar filtros
              </button>
            )}
            <button
              onClick={handleExportImageJson}
              disabled={filteredImagePrompts.length === 0}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Exporta a fila de imagem filtrada como JSON"
            >
              <FileText className="w-3 h-3" /> JSON-imagem
            </button>
            <button
              onClick={handleExportImageMd}
              disabled={filteredImagePrompts.length === 0}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Exporta a fila de imagem filtrada como Markdown"
            >
              <FileText className="w-3 h-3" /> MD-imagem
            </button>
          </div>
        </div>

        {filteredImagePrompts.length === 0 ? (
          <p className="text-gray-500 text-sm py-4 text-center">
            Nenhum prompt de imagem para este filtro.
          </p>
        ) : (
          <div className="space-y-2">
            {filteredImagePrompts.map(r => (
              <div key={r.id} className="flex items-center gap-3 p-3 rounded-lg bg-dark-800 border border-dark-700">
                <span className={`text-xs px-2 py-1 rounded font-medium ${
                  r.image_kind === 'quote' ? 'bg-brand-primary/10 text-brand-primary' : 'bg-brand-green/10 text-brand-green'
                }`}>
                  {r.image_kind === 'quote' ? 'Quote' : 'Photo'}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-300 truncate">{r.title}</p>
                  <p className="text-xs text-gray-500">{r.code}</p>
                </div>
                <span className="text-xs text-gray-500 whitespace-nowrap">{pbDateOnly(r.production_date)}</span>
                {r.status === 'generated' ? (
                  <button
                    onClick={() => handleMarkUsed(r.id)}
                    className="text-xs px-2 py-1 rounded font-medium hover:bg-brand-green/20 text-brand-green border border-brand-green/30 hover:border-brand-green/60 transition"
                    title="Marcar como postado"
                  >
                    Marcar usado
                  </button>
                ) : r.status === 'posted' ? (
                  <span className="text-xs px-2 py-1 rounded font-medium bg-brand-green/10 text-brand-green">
                    Postado
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {activeTab === 'slots' && (
      <div className="card mt-6">
        {/* Task 2.2 — Slots de imagem: CRUD simples de image_slots (catálogo compartilhado) */}
        <h3 className="text-sm font-semibold text-gray-400 mb-4">Slots de imagem</h3>

        {slotError && (
          <div className="mb-4 px-4 py-2 rounded-lg text-sm bg-brand-red/10 text-brand-red flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            {slotError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
          <div>
            <label className="label">Horário (HH:MM)</label>
            <input type="text" className="input-field" placeholder="09:00" value={slotHorario} onChange={e => setSlotHorario(e.target.value)} />
          </div>
          <div>
            <label className="label">Label</label>
            <input type="text" className="input-field" placeholder="Manhã" value={slotLabel} onChange={e => setSlotLabel(e.target.value)} />
          </div>
          <div>
            <label className="label">Tipo</label>
            <select
              className="select-field"
              value={slotKind}
              onChange={e => {
                setSlotKind(e.target.value)
                if (e.target.value !== 'quote') { setSlotEmotionCategories(''); setSlotIntensities('') }
              }}
            >
              <option value="photo">Photo</option>
              <option value="quote">Quote</option>
            </select>
          </div>
          <div>
            <label className="label">Formalidade (opcional)</label>
            <input type="text" className="input-field" placeholder="casual" value={slotFormality} onChange={e => setSlotFormality(e.target.value)} />
          </div>
          {slotKind === 'quote' && (
            <>
              <div>
                <label className="label">Categorias de emoção (vírgula)</label>
                <input type="text" className="input-field" placeholder="conexão emocional, humor" value={slotEmotionCategories} onChange={e => setSlotEmotionCategories(e.target.value)} />
              </div>
              <div>
                <label className="label">Intensidades (vírgula)</label>
                <input type="text" className="input-field" placeholder="1,2,3" value={slotIntensities} onChange={e => setSlotIntensities(e.target.value)} />
              </div>
            </>
          )}
        </div>

        <button onClick={handleCreateSlot} disabled={slotSubmitting} className="btn-primary flex items-center gap-2 mb-5">
          {slotSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          {slotSubmitting ? 'Salvando…' : 'Adicionar slot'}
        </button>

        {imageSlots.length === 0 ? (
          <p className="text-gray-500 text-sm py-2 text-center">Nenhum slot cadastrado.</p>
        ) : (
          <div className="space-y-2">
            {imageSlots.slice().sort((a, b) => slotMinutes(a) - slotMinutes(b)).map(slot => (
              <div key={slot.id} className="flex items-center gap-3 p-3 rounded-lg bg-dark-800 border border-dark-700">
                <span className="text-xs font-mono text-brand-yellow w-14">{slot.horario}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-300 truncate">
                    {slot.label} <span className="text-xs text-gray-500">({slot.image_kind})</span>
                  </p>
                  {slot.formality && <p className="text-xs text-gray-500">formalidade: {slot.formality}</p>}
                </div>
                <span className={`text-xs px-2 py-1 rounded font-medium whitespace-nowrap ${
                  slot.status === 'active' ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-700 text-gray-500'
                }`}>
                  {slot.status === 'active' ? 'ativo' : 'inativo'}
                </span>
                <button onClick={() => handleToggleSlotStatus(slot)} className="p-1.5 hover:bg-dark-600 rounded text-gray-400 hover:text-white" title="Alternar ativo/inativo">
                  <Power className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => handleDeleteSlot(slot.id)} className="p-1.5 hover:bg-dark-600 rounded text-brand-red" title="Excluir slot">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

    </div>
  )
}
