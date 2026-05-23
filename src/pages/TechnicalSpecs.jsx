import { useState, useEffect } from 'react'
import { getCollection, setCollection, generateId } from '../lib/storage'
import { Plus, Edit2, Trash2, X, Settings } from 'lucide-react'

const emptyForm = { name: '', technical_text: '', status: 'active' }

export default function TechnicalSpecs() {
  const [specs, setSpecs] = useState([])
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)

  useEffect(() => { setSpecs(getCollection('technical_specs')) }, [])

  function save() {
    if (!form.name || !form.technical_text) return
    let updated
    if (editing) {
      updated = specs.map(s => s.id === editing.id ? { ...s, ...form } : s)
    } else {
      updated = [...specs, { id: generateId(), ...form }]
    }
    setCollection('technical_specs', updated)
    setSpecs(updated)
    setShowModal(false)
    setEditing(null)
    setForm(emptyForm)
  }

  function handleEdit(spec) {
    setForm(spec)
    setEditing(spec)
    setShowModal(true)
  }

  function handleDelete(id) {
    if (!confirm('Deletar esta spec?')) return
    const updated = specs.filter(s => s.id !== id)
    setCollection('technical_specs', updated)
    setSpecs(updated)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Technical Specifications</h1>
          <p className="text-gray-500 text-sm">{specs.length} specs cadastradas</p>
        </div>
        <button onClick={() => { setForm(emptyForm); setEditing(null); setShowModal(true) }} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> Nova Spec
        </button>
      </div>

      <div className="space-y-4">
        {specs.map(spec => (
          <div key={spec.id} className="card">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-brand-primary" />
                <h3 className="font-semibold">{spec.name}</h3>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs px-2 py-0.5 rounded ${spec.status === 'active' ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-500 text-gray-400'}`}>
                  {spec.status}
                </span>
                <button onClick={() => handleEdit(spec)} className="p-1.5 hover:bg-dark-600 rounded text-gray-400 hover:text-white"><Edit2 className="w-4 h-4" /></button>
                <button onClick={() => handleDelete(spec.id)} className="p-1.5 hover:bg-brand-red/10 rounded text-gray-400 hover:text-brand-red"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
            <pre className="text-sm text-gray-400 whitespace-pre-wrap font-mono bg-dark-900 rounded-lg p-4 max-h-48 overflow-y-auto">
              {spec.technical_text}
            </pre>
          </div>
        ))}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{editing ? 'Editar' : 'Nova'} Technical Spec</h2>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="label">Nome</label>
                <input className="input-field" value={form.name} onChange={e => setForm({...form, name: e.target.value})} />
              </div>
              <div>
                <label className="label">Texto Técnico Completo</label>
                <textarea className="input-field h-64 font-mono text-sm" value={form.technical_text} onChange={e => setForm({...form, technical_text: e.target.value})} />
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
