import { useState, useEffect } from 'react'
import pb from '../lib/pb'
import { addItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import { checkForbiddenWords } from '../lib/reviewerUtils'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import { buildPrompt, formatAiCaption, validatePromptSelection, checkAlerts, generateRandomPrompt, SLOT_DEFAULTS } from '../lib/promptEngine'
import { copyToClipboard, exportAsMarkdown } from '../lib/exportUtils'
import { Wand2, Copy, Download, Save, Shuffle, CheckCircle, AlertTriangle, Info, Loader2 } from 'lucide-react'

export default function PromptGenerator() {
  const [selectedPageId, setSelectedPageId] = useState('')
  const [selectedScenarioId, setSelectedScenarioId] = useState('')
  const [selectedSpeechId, setSelectedSpeechId] = useState('')
  const [selectedOutfitId, setSelectedOutfitId] = useState('')
  const [selectedTechId, setSelectedTechId] = useState('')
  const [selectedSlot, setSelectedSlot] = useState('')
  const [generatedPrompt, setGeneratedPrompt] = useState('')
  const [generatedCaption, setGeneratedCaption] = useState('')
  const [useAiCaption, setUseAiCaption] = useState(false)
  const [captionLoading, setCaptionLoading] = useState(false)
  const [alerts, setAlerts] = useState([])
  const [copied, setCopied] = useState(false)
  const [copiedCaption, setCopiedCaption] = useState(false)
  const [saved, setSaved] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const API_URL = window.location.hostname === 'localhost' ? 'http://localhost:3050' : window.location.origin

  // 6 independent useCollection calls — D-02: primary drives loading guard, all equal here
  const { data: pagesRaw, loading: lPages, error: ePages, refetch: refetchPages } = useCollection('pages')
  const { data: personasRaw, loading: lPersonas, error: ePersonas, refetch: refetchPersonas } = useCollection('personas')
  const { data: scenariosRaw, loading: lScenarios, error: eScenarios, refetch: refetchScenarios } = useCollection('scenarios')
  const { data: speechesRaw, loading: lSpeeches, error: eSpeeches, refetch: refetchSpeeches } = useCollection('speeches')
  const { data: outfitsRaw, loading: lOutfits, error: eOutfits, refetch: refetchOutfits } = useCollection('outfits')
  const { data: technicalSpecsRaw, loading: lTechSpecs, error: eTechSpecs, refetch: refetchTechSpecs } = useCollection('technical_specs')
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
  const slots = (slotsRaw ?? []).filter(s => s.status === 'active').map(s => ({ slot: s.horario, label: s.label, intensities: s.intensities ?? [], categories: s.emotion_categories ?? [] }))
  const effectiveSlots = slots.length > 0 ? slots : SLOT_DEFAULTS

  // Auto-select tech spec when only one exists
  useEffect(() => {
    if (technicalSpecs.length === 1) {
      setSelectedTechId(technicalSpecs[0].id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [technicalSpecsRaw])

  // Async alerts check — checkAlerts is now async (promptEngine calls getCollection)
  useEffect(() => {
    if (!selectedPageId || !selectedSpeechId || !selectedScenarioId) {
      setAlerts([])
      return
    }
    let cancelled = false
    const slot = effectiveSlots.find(s => s.slot === selectedSlot)
    const speech = speeches.find(s => s.id === selectedSpeechId)
    checkAlerts({
      pageId: selectedPageId,
      speechId: selectedSpeechId,
      scenarioId: selectedScenarioId,
      slotIntensity: slot?.intensities,
      speechIntensity: speech?.intensity_level
    }).then(newAlerts => {
      if (!cancelled) setAlerts(newAlerts)
    }).catch(() => {
      // non-critical: alerts are advisory only, ignore errors
    })
    return () => { cancelled = true }
  }, [selectedPageId, selectedSpeechId, selectedScenarioId, selectedSlot])

  function handleRefetchAll() {
    refetchPages(); refetchPersonas(); refetchScenarios()
    refetchSpeeches(); refetchOutfits(); refetchTechSpecs()
  }

  if (allLoading) return <LoadingState label="Carregando gerador…" />
  if (anyError) return <ErrorState message={(anyError).message} onRetry={handleRefetchAll} />

  const selectedPage = pages.find(p => p.id === selectedPageId)
  const persona = selectedPage ? personas.find(p => p.id === selectedPage.persona_id) : null

  // Catálogo compartilhado: filtra por archetype (D-02, Phase 10). Fallback para itens sem archetype (transição).
  const matchScenarios = persona ? scenarios.filter(s => s.archetype === persona.archetype) : []
  const fallbackScenarios = persona ? scenarios.filter(s => !s.archetype) : []
  const filteredScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
  const matchOutfits = persona ? outfits.filter(o => o.archetype === persona.archetype) : []
  const fallbackOutfits = persona ? outfits.filter(o => !o.archetype) : []
  const filteredOutfits = matchOutfits.length > 0 ? matchOutfits : fallbackOutfits
  const filteredSpeeches = selectedPage ? speeches.filter(s => s.language === selectedPage.language) : speeches

  async function handleGenerate() {
    const scenario = scenarios.find(s => s.id === selectedScenarioId)
    const speech = speeches.find(s => s.id === selectedSpeechId)
    const outfit = outfits.find(o => o.id === selectedOutfitId)
    const techSpec = technicalSpecs.find(t => t.id === selectedTechId)

    const errors = validatePromptSelection({ persona, scenario, speech, outfit, technicalSpec: techSpec })
    if (errors.length > 0) {
      setAlerts(errors.map(e => ({ type: 'error', message: e })))
      return
    }

    const { prompt, caption } = buildPrompt({ persona, scenario, speech, outfit, technicalSpec: techSpec })
    setGeneratedPrompt(prompt)
    setSaved(false)
    setCopied(false)
    // Use template caption as immediate fallback (replaced by AI if toggle active)
    setGeneratedCaption(caption)

    if (useAiCaption) {
      setCaptionLoading(true)
      try {
        const res = await fetch(`${API_URL}/api/generate-captions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + pb.authStore.token },
          body: JSON.stringify({ speeches: [{ speech_text: speech.speech_text, emotion_category: speech.emotion_category }] }),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        // null = legenda descartada (pede ação, 08/10/2026) → fica a de template
        const formatted = formatAiCaption(data.captions?.[0])
        if (formatted) setGeneratedCaption(formatted)
      } catch {
        setAlerts(prev => [...prev, { type: 'error', message: 'Legenda IA indisponível — usando template' }])
        // caption template already set above — maintain it
      } finally {
        setCaptionLoading(false)
      }
    }
  }

  async function handleRandomGenerate() {
    if (!selectedPageId) {
      setAlerts([{ type: 'error', message: 'Selecione uma página primeiro' }])
      return
    }

    const result = await generateRandomPrompt(selectedPageId, effectiveSlots)
    if (!result) {
      setAlerts([{ type: 'error', message: 'Não foi possível gerar — verifique os dados da página' }])
      return
    }

    setSelectedScenarioId(result.scenario.id)
    setSelectedSpeechId(result.speech.id)
    setSelectedOutfitId(result.outfit.id)
    setSelectedTechId(result.techSpec.id)

    setGeneratedPrompt(result.prompt)
    setGeneratedCaption(result.caption)
    setSaved(false)
    setCopied(false)
    setAlerts([{ type: 'success', message: '✨ Prompt aleatório gerado com sucesso!' }])
  }

  function handleCopy() {
    copyToClipboard(generatedPrompt)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function handleCopyCaption() {
    copyToClipboard(generatedCaption)
    setCopiedCaption(true)
    setTimeout(() => setCopiedCaption(false), 2000)
  }

  function handleExport() {
    const scenario = scenarios.find(s => s.id === selectedScenarioId)
    const filename = `prompt-${persona?.persona_id || 'P'}-${scenario?.scenario_code || 'R'}-${new Date().toISOString().split('T')[0]}.md`
    exportAsMarkdown(generatedPrompt, filename)
  }

  /**
   * D-06: Enrich promptData with reviewer fields if forbidden-word check fires.
   * REVIEW-07: no-op when reviewerConfig is null or enabled=false.
   */
  function applyForbiddenWordCheck(promptData) {
    if (!reviewerConfig?.enabled || !reviewerConfig?.forbidden_words?.length) return promptData
    const textToCheck = [promptData.final_prompt, promptData.caption].filter(Boolean).join(' ')
    const hit = checkForbiddenWords(textToCheck, reviewerConfig.forbidden_words)
    if (!hit) return promptData
    return { ...promptData, reviewer_pass: false, reviewer_reason: 'palavra proibida: ' + hit }
  }

  async function handleSave() {
    setError('')
    setSubmitting(true)
    try {
      const promptData = applyForbiddenWordCheck({
        page_id: selectedPageId,
        persona_id: persona?.id,
        scenario_id: selectedScenarioId,
        speech_id: selectedSpeechId,
        outfit_id: selectedOutfitId,
        technical_id: selectedTechId,
        final_prompt: generatedPrompt,
        caption: generatedCaption,
        production_date: new Date().toISOString().split('T')[0],
        post_slot: selectedSlot || null,
        status: 'generated',
        used_at: null,
        notes: '',
      })
      await addItem('generated_prompts', promptData)
      setSaved(true)
    } catch (err) {
      setError(mapPbError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleMarkUsed() {
    setError('')
    setSubmitting(true)
    try {
      const promptData = applyForbiddenWordCheck({
        page_id: selectedPageId,
        persona_id: persona?.id,
        scenario_id: selectedScenarioId,
        speech_id: selectedSpeechId,
        outfit_id: selectedOutfitId,
        technical_id: selectedTechId,
        final_prompt: generatedPrompt,
        caption: generatedCaption,
        production_date: new Date().toISOString().split('T')[0],
        post_slot: selectedSlot || null,
        status: 'posted',
        used_at: new Date().toISOString(),
        notes: '',
      })
      await addItem('generated_prompts', promptData)
      setSaved(true)
    } catch (err) {
      setError(mapPbError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Prompt Generator</h1>
          <p className="text-gray-500 text-sm">Monte o prompt perfeito ou gere aleatório</p>
        </div>
        <button onClick={handleRandomGenerate} className="btn-secondary flex items-center gap-2">
          <Shuffle className="w-4 h-4" />
          Random Generate
        </button>
      </div>

      {/* Alerts */}
      {alerts.length > 0 && (
        <div className="mb-4 space-y-2">
          {alerts.map((alert, i) => (
            <div key={i} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm ${
              alert.type === 'error' ? 'bg-brand-red/10 text-brand-red' :
              alert.type === 'warning' ? 'bg-brand-yellow/10 text-brand-yellow' :
              alert.type === 'success' ? 'bg-brand-green/10 text-brand-green' :
              'bg-brand-primary/10 text-brand-primary'
            }`}>
              {alert.type === 'error' && <AlertTriangle className="w-4 h-4" />}
              {alert.type === 'warning' && <AlertTriangle className="w-4 h-4" />}
              {alert.type === 'success' && <CheckCircle className="w-4 h-4" />}
              {alert.type === 'info' && <Info className="w-4 h-4" />}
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

          {/* Scenario */}
          <div className="card">
            <label className="label">2. Cenário</label>
            <select className="select-field" value={selectedScenarioId} onChange={e => setSelectedScenarioId(e.target.value)} disabled={!persona}>
              <option value="">Selecionar cenário...</option>
              {filteredScenarios.map(s => <option key={s.id} value={s.id}>[{s.scenario_code}] {s.scenario_name}</option>)}
            </select>
          </div>

          {/* Speech */}
          <div className="card">
            <label className="label">3. Fala</label>
            <select className="select-field" value={selectedSpeechId} onChange={e => setSelectedSpeechId(e.target.value)}>
              <option value="">Selecionar fala...</option>
              {filteredSpeeches.map(s => (
                <option key={s.id} value={s.id}>[{s.speech_code}] {s.speech_text.substring(0, 60)}... (Int: {s.intensity_level})</option>
              ))}
            </select>
            {selectedSpeechId && (() => {
              const sp = speeches.find(s => s.id === selectedSpeechId)
              return sp ? (
                <div className="mt-2 text-xs text-gray-400">
                  <span className="text-brand-accent">{sp.emotion_category}</span> · Intensidade {sp.intensity_level} · Goal: {sp.engagement_goal}
                </div>
              ) : null
            })()}
          </div>

          {/* Outfit */}
          <div className="card">
            <label className="label">4. Roupa</label>
            <select className="select-field" value={selectedOutfitId} onChange={e => setSelectedOutfitId(e.target.value)} disabled={!persona}>
              <option value="">Selecionar roupa...</option>
              {filteredOutfits.map(o => <option key={o.id} value={o.id}>[{o.outfit_code}] {o.outfit_description.substring(0, 60)}...</option>)}
            </select>
          </div>

          {/* Technical Spec */}
          <div className="card">
            <label className="label">5. Technical Specifications</label>
            <select className="select-field" value={selectedTechId} onChange={e => setSelectedTechId(e.target.value)}>
              <option value="">Selecionar spec...</option>
              {technicalSpecs.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>

          {/* Slot */}
          <div className="card">
            <label className="label">6. Slot do Dia (opcional)</label>
            <select className="select-field" value={selectedSlot} onChange={e => setSelectedSlot(e.target.value)}>
              <option value="">Sem slot definido</option>
              {effectiveSlots.map(s => <option key={s.slot} value={s.slot}>{s.label}</option>)}
            </select>
          </div>

          {/* Generate Button */}
          <button onClick={handleGenerate} className="btn-primary w-full flex items-center justify-center gap-2 py-3 text-base">
            <Wand2 className="w-5 h-5" />
            Generate Prompt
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
                  <button onClick={handleExport} className="p-2 rounded-lg hover:bg-dark-600 text-gray-400" title="Exportar .md">
                    <Download className="w-4 h-4" />
                  </button>
                  <button onClick={handleSave} disabled={submitting} className={`p-2 rounded-lg transition ${saved ? 'bg-brand-green/10 text-brand-green' : 'hover:bg-dark-600 text-gray-400'}`} title="Salvar">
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
                  Selecione os componentes e clique em<br />"Generate Prompt" ou "Random Generate"
                </p>
              </div>
            )}
          </div>

          {/* Legenda field — only shown when prompt was generated */}
          {generatedPrompt && (
            <div className="card">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <h3 className="text-sm font-semibold text-gray-400">Legenda</h3>
                  <label className="flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={useAiCaption}
                      onChange={e => setUseAiCaption(e.target.checked)}
                      className="w-3.5 h-3.5 accent-brand-primary"
                    />
                    Legenda IA
                    {captionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-primary" />}
                  </label>
                </div>
                <button
                  onClick={handleCopyCaption}
                  disabled={!generatedCaption}
                  className={`p-2 rounded-lg transition ${copiedCaption ? 'bg-brand-green/10 text-brand-green' : 'hover:bg-dark-600 text-gray-400'} disabled:opacity-30`}
                  title="Copiar legenda"
                >
                  {copiedCaption ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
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
                {copied ? 'Copiado!' : 'Copy Prompt'}
              </button>
              <button onClick={handleCopyCaption} disabled={!generatedCaption} className="btn-secondary flex-1 flex items-center justify-center gap-2 disabled:opacity-30">
                <Copy className="w-4 h-4" />
                {copiedCaption ? 'Copiado!' : 'Copy Legenda'}
              </button>
              <button onClick={handleMarkUsed} disabled={submitting} className="btn-success flex items-center justify-center gap-2 px-4">
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Salvando…
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    Mark as Used
                  </>
                )}
              </button>
              <button onClick={handleExport} className="btn-secondary flex items-center justify-center gap-2">
                <Download className="w-4 h-4" />
                .md
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
