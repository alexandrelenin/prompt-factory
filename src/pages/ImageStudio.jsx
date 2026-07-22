import { useState } from 'react'
import pb from '../lib/pb'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import { buildImagePrompt } from '../lib/imageEngine'
import { copyToClipboard, exportAsJson } from '../lib/exportUtils'
import { pbDateOnly } from '../lib/dates'
import { Wand2, Copy, Save, CheckCircle, AlertTriangle, Loader2, FileText, Filter } from 'lucide-react'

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

  // 7 independent useCollection calls — mirrors PromptGenerator's pattern (D-02).
  const { data: pagesRaw, loading: lPages, error: ePages, refetch: refetchPages } = useCollection('pages')
  const { data: personasRaw, loading: lPersonas, error: ePersonas, refetch: refetchPersonas } = useCollection('personas')
  const { data: scenariosRaw, loading: lScenarios, error: eScenarios, refetch: refetchScenarios } = useCollection('scenarios')
  const { data: outfitsRaw, loading: lOutfits, error: eOutfits, refetch: refetchOutfits } = useCollection('outfits')
  const { data: gesturesRaw, loading: lGestures, error: eGestures, refetch: refetchGestures } = useCollection('image_gestures')
  const { data: specsRaw, loading: lSpecs, error: eSpecs, refetch: refetchSpecs } = useCollection('image_specs')
  const { data: speechesRaw, loading: lSpeeches, error: eSpeeches, refetch: refetchSpeeches } = useCollection('speeches')

  // Task 1.4 — "Fila de imagem" queue list. Owner-scoped by the collection's API rule.
  // NOTE: image_prompts has NO created/updated field — never sort by 'created' (400).
  const { data: imagePromptsRaw } = useCollection('image_prompts')

  const allLoading = lPages || lPersonas || lScenarios || lOutfits || lGestures || lSpecs || lSpeeches
  const anyError = ePages || ePersonas || eScenarios || eOutfits || eGestures || eSpecs || eSpeeches

  const pages = (pagesRaw ?? []).filter(p => p.status === 'active')
  const personas = (personasRaw ?? []).filter(p => p.status === 'active')
  const scenarios = (scenariosRaw ?? []).filter(s => s.status === 'active')
  const outfits = (outfitsRaw ?? []).filter(o => o.status === 'active')
  const gestures = (gesturesRaw ?? []).filter(g => g.status === 'active')
  const specs = (specsRaw ?? []).filter(s => s.status === 'active')
  const speeches = (speechesRaw ?? []).filter(s => s.status === 'active')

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
  const imagePrompts = imagePromptsRaw ?? []
  const filteredImagePrompts = imagePrompts.filter(r => {
    if (filterImgPageId && r.page_id !== filterImgPageId) return false
    if (filterImgDate && pbDateOnly(r.production_date) !== filterImgDate) return false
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
              {filteredScenarios.map(s => <option key={s.id} value={s.id}>[{s.scenario_code}] {s.scenario_name}</option>)}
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

      {/* Task 1.4 — Fila de imagem: lista + filtro (página/data) + export JSON-imagem */}
      <div className="card mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-sm font-semibold text-gray-400">Fila de imagem</h3>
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
            {(filterImgPageId || filterImgDate) && (
              <button onClick={() => { setFilterImgPageId(''); setFilterImgDate('') }} className="text-xs text-gray-500 hover:text-white">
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
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
