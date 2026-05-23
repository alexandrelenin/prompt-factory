import { useState, useEffect } from 'react'
import { getCollection, setCollection, generateId } from '../lib/storage'
import { Plus, Edit2, Trash2, X, Shirt } from 'lucide-react'

const emptyForm = {
  persona_id: '', outfit_code: '', outfit_description: '',
  color_palette: '', style: '', status: 'active'
}

export default function Outfits() {
  const [outfits, setOutfits] = useState([])
  const [personas, setPersonas] = useState([])
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)

  useEffect(() => {
    setOutfits(getCollection('outfits'))
    setPersonas(getCollection('personas'))
  }, [])

  function save() {
    if (!form.outfit_code || !form.outfit_description) return
    let updated
    if (editing) {
      updated = outfits.map(o => o.id === editing.id ? { ...o, ...form } : o)
    } else {
      updated = [...outfits, { id: generateId(), ...form }]
    }
    setCollection('outfits', updated)
    setOutfits(updated)
    setShowModal(false)
    setEditing(null)
    setForm(emptyForm)
  }

  function handleEdit(outfit) {
    setForm(outfit)
    setEditing(outfit)
    setShowModal(true)
  }

  function handleDelete(id) {
    if (!confirm('Deletar esta roupa?')) return
    const updated = outfits.filter(o => o.id !== id)
    setCollection('outfits', updated)
    setOutfits(updated)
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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {outfits.map(outfit => {
          const persona = personas.find(p => p.id === outfit.persona_id)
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
                  {personas.map(p => <option key={p.id} value={p.id}>{p.persona_name}</option>)}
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
