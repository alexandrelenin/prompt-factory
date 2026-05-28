import { useState } from 'react'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, Trash2, X, Shirt } from 'lucide-react'

const emptyForm = {
  persona_id: '', outfit_code: '', outfit_description: '',
  color_palette: '', style: '', status: 'active'
}

export default function Outfits() {
  const { data: outfits, loading, error, refetch } = useCollection('outfits')
  const { data: personas } = useCollection('personas')

  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [inlineError, setInlineError] = useState('')

  if (loading) return <LoadingState label="Carregando outfits…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />
  if (outfits.length === 0) return (
    <EmptyState
      icon={Shirt}
      heading="Nenhum outfit ainda"
      body='Crie um outfit pelo botão "Nova Roupa" acima.'
    />
  )

  async function save() {
    if (!form.outfit_code || !form.outfit_description) return
    try {
      if (editing) await updateItem('outfits', editing.id, form)
      else         await addItem('outfits', form)
      refetch()
      setShowModal(false)
      setEditing(null)
      setForm(emptyForm)
    } catch (err) {
      setInlineError(mapPbError(err).message)
    }
  }

  function handleEdit(outfit) {
    setForm(outfit)
    setEditing(outfit)
    setShowModal(true)
  }

  async function handleDelete(id) {
    if (!confirm('Deletar esta roupa?')) return
    try {
      await deleteItem('outfits', id)
      refetch()
    } catch (err) {
      setInlineError('Não foi possível deletar. Tente novamente.')
      refetch()
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Outfits</h1>
          <p className="text-gray-500 text-sm">{outfits.length} roupas cadastradas</p>
        </div>
        <button onClick={() => { setForm(emptyForm); setEditing(null); setShowModal(true) }} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> Nova Roupa
        </button>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {outfits.map(outfit => {
          const persona = personas?.find(p => p.id === outfit.persona_id)
          return (
            <div key={outfit.id} className="card">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Shirt className="w-4 h-4 text-brand-yellow" />
                  <span className="text-xs font-mono text-brand-yellow">{outfit.outfit_code}</span>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded ${outfit.status === 'active' ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-500 text-gray-400'}`}>
                  {outfit.status}
                </span>
              </div>
              <p className="text-sm text-gray-300 mb-2">{outfit.outfit_description}</p>
              <div className="flex gap-2 text-xs text-gray-500">
                {outfit.color_palette && <span className="px-2 py-0.5 bg-dark-700 rounded">{outfit.color_palette}</span>}
                {outfit.style && <span className="px-2 py-0.5 bg-dark-700 rounded">{outfit.style}</span>}
              </div>
              {persona && <p className="text-xs text-gray-500 mt-2">Persona: {persona.persona_name}</p>}
              <div className="flex gap-2 mt-3 pt-3 border-t border-dark-600">
                <button onClick={() => handleEdit(outfit)} className="p-2 hover:bg-dark-600 rounded-lg text-gray-400 hover:text-white"><Edit2 className="w-4 h-4" /></button>
                <button onClick={() => handleDelete(outfit.id)} className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{editing ? 'Editar' : 'Nova'} Roupa</h2>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="label">Persona</label>
                <select className="select-field" value={form.persona_id} onChange={e => setForm({...form, persona_id: e.target.value})}>
                  <option value="">Selecionar...</option>
                  {(personas ?? []).map(p => <option key={p.id} value={p.id}>{p.persona_name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Código</label>
                  <input className="input-field" placeholder="O01" value={form.outfit_code} onChange={e => setForm({...form, outfit_code: e.target.value})} />
                </div>
                <div>
                  <label className="label">Estilo</label>
                  <input className="input-field" value={form.style} onChange={e => setForm({...form, style: e.target.value})} />
                </div>
              </div>
              <div>
                <label className="label">Descrição da Roupa</label>
                <textarea className="input-field h-24" value={form.outfit_description} onChange={e => setForm({...form, outfit_description: e.target.value})} />
              </div>
              <div>
                <label className="label">Paleta de Cores</label>
                <input className="input-field" value={form.color_palette} onChange={e => setForm({...form, color_palette: e.target.value})} />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="select-field" value={form.status} onChange={e => setForm({...form, status: e.target.value})}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowModal(false)} className="btn-secondary flex-1">Cancelar</button>
              <button onClick={save} className="btn-primary flex-1">Salvar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
