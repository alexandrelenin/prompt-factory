import { AlertTriangle, Loader2, Plus, Trash2, Power } from 'lucide-react'

// Task 2.2 — image_slots: local copy for this panel's list sort. The parent
// (ImageStudio.jsx) keeps its OWN copy of this same one-liner, since its
// `activeImageSlots` (passed to LotePanel) also depends on it — see Task 5 brief.
const slotMinutes = (s) => { const [h, m] = String(s.horario || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : Number.MAX_SAFE_INTEGER }

export default function SlotsPanel({
  imageSlots,
  slotError, slotHorario, slotLabel, slotKind, slotFormality, slotEmotionCategories, slotIntensities, slotSubmitting,
  setSlotHorario, setSlotLabel, setSlotKind, setSlotFormality, setSlotEmotionCategories, setSlotIntensities,
  handleCreateSlot, handleToggleSlotStatus, handleDeleteSlot,
}) {
  return (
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
  )
}
