import { useState } from 'react'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, Trash2, X, Settings } from 'lucide-react'

const emptyForm = { name: '', technical_text: '', camera_type: '', companion_role: '', status: 'active' }

export default function TechnicalSpecs() {
  const { data: specs, loading, error, refetch } = useCollection('technical_specs')

  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [inlineError, setInlineError] = useState('')

  if (loading) return <LoadingState label="Carregando especificações…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  async function save() {
    if (!form.name || !form.technical_text) return
    try {
      if (editing) await updateItem('technical_specs', editing.id, form)
      else         await addItem('technical_specs', form)
      refetch()
      setShowModal(false)
      setEditing(null)
      setForm(emptyForm)
    } catch (err) {
      setInlineError(mapPbError(err).message)
    }
  }

  function handleEdit(spec) {
    setForm(spec)
    setEditing(spec)
    setShowModal(true)
  }

  async function handleDelete(id) {
    if (!confirm('Deletar esta spec?')) return
    try {
      await deleteItem('technical_specs', id)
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
          <h1 className="text-2xl font-bold">Technical Specifications</h1>
          <p className="text-gray-500 text-sm">{specs.length} specs cadastradas</p>
        </div>
        <button onClick={() => { setForm(emptyForm); setEditing(null); setShowModal(true) }} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> Nova Spec
        </button>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {specs.length === 0 && (
        <div>
          <EmptyState
            icon={Settings}
            heading="Nenhuma especificação técnica ainda"
            body='Crie uma especificação pelo botão abaixo.'
          />
          <div className="flex justify-center mt-4">
            <button onClick={() => { setForm(emptyForm); setEditing(null); setShowModal(true) }} className="btn-primary flex items-center gap-2">
              <Plus className="w-4 h-4" /> Nova Spec
            </button>
          </div>
        </div>
      )}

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
                {spec.camera_type && <span className="text-xs px-2 py-0.5 bg-dark-700 rounded ml-2">{spec.camera_type}</span>}
                {spec.camera_type === 'companion' && (
                  <span className="text-xs px-2 py-0.5 bg-dark-700 rounded ml-2 text-brand-accent">
                    {spec.companion_role === 'mother' ? 'mãe' : 'filha'}
                  </span>
                )}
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
                <label className="label">Tipo de Câmera</label>
                <select className="select-field" value={form.camera_type} onChange={e => setForm({...form, camera_type: e.target.value})}>
                  <option value="">Não classificado</option>
                  <option value="standard">Standard (selfie)</option>
                  <option value="companion">Acompanhante (ambos no frame)</option>
                  <option value="family">Família (protagonista + 1 familiar mudo)</option>
                  <option value="dialogue">Diálogo (close-up cinematográfico)</option>
                  <option value="walk">Caminhada (tracking shot)</option>
                  <option value="vehicle">Veículo (selfie de mão ancorada)</option>
                </select>
              </div>
              {/* PF-3C — o papel casa a spec com a cena. Uma spec companion sem papel
                  é tratada como `daughter` pelo motor; declarar evita que a cena da
                  mãe caia numa spec que descreve uma filha de 25-32 anos. */}
              {form.camera_type === 'companion' && (
                <div>
                  <label className="label">Papel do acompanhante</label>
                  <select className="select-field" value={form.companion_role || ''} onChange={e => setForm({...form, companion_role: e.target.value})}>
                    <option value="">Filha (padrão, campo vazio)</option>
                    <option value="daughter">Filha adulta (25-32)</option>
                    <option value="mother">Mãe idosa</option>
                  </select>
                </div>
              )}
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
