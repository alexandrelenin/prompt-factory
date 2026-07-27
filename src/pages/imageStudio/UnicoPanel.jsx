import { Wand2, Copy, Save, CheckCircle, Loader2 } from 'lucide-react'

export default function UnicoPanel({
  pages, persona, filteredScenarios, filteredOutfits, gestures, specs, filteredSpeeches,
  selectedPageId, kind, selectedScenarioId, selectedOutfitId, selectedGestureId, selectedSpecId, selectedSpeechId,
  generatedPrompt, generatedCaption, copied, saved, submitting,
  setSelectedPageId, setKind, setSelectedScenarioId, setSelectedOutfitId, setSelectedGestureId, setSelectedSpecId, setSelectedSpeechId,
  handleGenerate, handleCopy, handleSave,
}) {
  return (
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
  )
}
