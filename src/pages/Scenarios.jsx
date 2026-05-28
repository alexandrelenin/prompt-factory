import { useState } from 'react'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, Trash2, X, MapPin } from 'lucide-react'

const emptyForm = {
  persona_id: '', scenario_code: '', scenario_name: '', scenario_description: '',
  environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: '', status: 'active'
}

export default function Scenarios() {
  const { data: scenarios, loading, error, refetch } = useCollection('scenarios')
  const { data: personas } = useCollection('personas')

  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [filterCategory, setFilterCategory] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [inlineError, setInlineError] = useState('')
  const perPage = 12

  if (loading) return <LoadingState label="Carregando cenários…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />
  if (scenarios.length === 0) return (
    <EmptyState
      icon={MapPin}
      heading="Nenhum cenário ainda"
      body='Crie um cenário pelo botão "Novo Cenário" acima.'
    />
  )

  const CATEGORY_LABELS = {
    'R': 'Ranch / Fazenda',
    'CAR': 'Ferrari / Carro de Luxo',
    'BEA': 'Praia Exclusiva',
    'MAN': 'Mansão por Dentro',
    'GOU': 'Área Gourmet / Churrasco de Luxo',
    'GOL': 'Campo de Golfe / Clube de Elite',
    'JET': 'Jato Particular',
    'POO': 'Mansão com Piscina'
  }
  const categories = [...new Set(scenarios.map(s => s.scenario_code?.replace(/\d+/g, '')).filter(Boolean))]
  const filtered = filterCategory ? scenarios.filter(s => s.scenario_code?.startsWith(filterCategory)) : scenarios
  const totalPages = Math.ceil(filtered.length / perPage)
  const paginated = filtered.slice((currentPage - 1) * perPage, currentPage * perPage)

  async function save() {
    if (!form.scenario_name || !form.scenario_code) return
    // scenarios is a shared catalog (Phase 1 D-08) — storage.js wrapper intentionally does NOT inject owner
    const payload = { ...form }
    try {
      if (editing) await updateItem('scenarios', editing.id, payload)
      else         await addItem('scenarios', payload)
      refetch()
      setShowModal(false)
      setEditing(null)
      setForm(emptyForm)
    } catch (err) {
      setInlineError(mapPbError(err).message)
    }
  }

  function handleEdit(scenario) {
    setForm(scenario)
    setEditing(scenario)
    setShowModal(true)
  }

  async function handleDelete(id) {
    if (!confirm('Deletar este cenário?')) return
    try {
      await deleteItem('scenarios', id)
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
          <h1 className="text-2xl font-bold">Scenarios</h1>
          <p className="text-gray-500 text-sm">{scenarios.length} cenários cadastrados</p>
        </div>
        <button onClick={() => { setForm(emptyForm); setEditing(null); setShowModal(true) }} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> Novo Cenário
        </button>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {/* Filter */}
      <div className="mb-4">
        <select className="select-field w-64" value={filterCategory} onChange={e => { setFilterCategory(e.target.value); setCurrentPage(1) }}>
          <option value="">Todas as categorias</option>
          {categories.map(c => <option key={c} value={c}>{CATEGORY_LABELS[c] || c}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {paginated.map(scenario => (
          <div key={scenario.id} className="card">
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-brand-accent" />
                <span className="text-xs font-mono text-brand-accent">{scenario.scenario_code}</span>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded ${scenario.status === 'active' ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-500 text-gray-400'}`}>
                {scenario.status}
              </span>
            </div>
            <h3 className="font-semibold mb-2">{scenario.scenario_name}</h3>
            <p className="text-sm text-gray-400 line-clamp-3 mb-2">{scenario.scenario_description}</p>
            <div className="flex gap-2 text-xs text-gray-500">
              <span className="px-2 py-0.5 bg-dark-700 rounded">{scenario.environment_type}</span>
              <span className="px-2 py-0.5 bg-dark-700 rounded">{scenario.time_of_day}</span>
              <span className="px-2 py-0.5 bg-dark-700 rounded">{scenario.visual_mood}</span>
            </div>
            <div className="flex gap-2 mt-3 pt-3 border-t border-dark-600">
              <button onClick={() => handleEdit(scenario)} className="p-2 hover:bg-dark-600 rounded-lg text-gray-400 hover:text-white"><Edit2 className="w-4 h-4" /></button>
              <button onClick={() => handleDelete(scenario.id)} className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-500">
            Mostrando {(currentPage - 1) * perPage + 1}–{Math.min(currentPage * perPage, filtered.length)} de {filtered.length}
          </p>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 text-sm rounded border border-dark-600 hover:bg-dark-600 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              Anterior
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2)
              .reduce((acc, p, i, arr) => {
                if (i > 0 && p - arr[i - 1] > 1) acc.push('...')
                acc.push(p)
                return acc
              }, [])
              .map((p, i) =>
                p === '...' ? (
                  <span key={`dots-${i}`} className="px-2 text-gray-500">...</span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setCurrentPage(p)}
                    className={`px-3 py-1.5 text-sm rounded border ${
                      currentPage === p
                        ? 'border-brand-primary bg-brand-primary/20 text-brand-primary font-bold'
                        : 'border-dark-600 hover:bg-dark-600'
                    }`}
                  >
                    {p}
                  </button>
                )
              )
            }
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1.5 text-sm rounded border border-dark-600 hover:bg-dark-600 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              Próximo
            </button>
          </div>
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{editing ? 'Editar' : 'Novo'} Cenário</h2>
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
                  <input className="input-field" placeholder="R01" value={form.scenario_code} onChange={e => setForm({...form, scenario_code: e.target.value})} />
                </div>
                <div>
                  <label className="label">Nome</label>
                  <input className="input-field" value={form.scenario_name} onChange={e => setForm({...form, scenario_name: e.target.value})} />
                </div>
              </div>
              <div>
                <label className="label">Descrição do Cenário</label>
                <textarea className="input-field h-24" value={form.scenario_description} onChange={e => setForm({...form, scenario_description: e.target.value})} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label">Ambiente</label>
                  <select className="select-field" value={form.environment_type} onChange={e => setForm({...form, environment_type: e.target.value})}>
                    <option value="outdoor">Outdoor</option>
                    <option value="indoor">Indoor</option>
                  </select>
                </div>
                <div>
                  <label className="label">Horário</label>
                  <select className="select-field" value={form.time_of_day} onChange={e => setForm({...form, time_of_day: e.target.value})}>
                    <option value="sunrise">Sunrise</option>
                    <option value="morning">Morning</option>
                    <option value="afternoon">Afternoon</option>
                    <option value="sunset">Sunset</option>
                    <option value="night">Night</option>
                  </select>
                </div>
                <div>
                  <label className="label">Mood Visual</label>
                  <input className="input-field" value={form.visual_mood} onChange={e => setForm({...form, visual_mood: e.target.value})} />
                </div>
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
