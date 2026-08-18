import { useState } from 'react'
import pb from '../lib/pb'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, Trash2, X, MapPin, Sparkles, Loader2 } from 'lucide-react'
// Fonte única dos enums (motor + guarda). Copiar aqui foi o desvio D1 da PF-3B:
// a cópia defasada apaga em silêncio o campo do cenário que a IA acabou de gerar.
import { VALID_SCENARIO_TYPES, VALID_SPEAKERS, VALID_COMPANION_ROLES } from '../lib/vehicleSpecGuard'

const ARCHETYPES = [
  "rancheiro","magnata","capitao","medico","vinhateiro",
  "escritor","bombeiro","chef","musico","carpinteiro","arquiteto"
]

const emptyForm = {
  persona_id: '', scenario_code: '', scenario_name: '', scenario_description: '',
  environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: '', categoria_variedade: '',
  archetype: '', scenario_type: '', speaker: 'main', companion_role: '', status: 'active'
}

export default function Scenarios() {
  const { data: scenarios, loading, error, refetch } = useCollection('scenarios')
  const { data: personas } = useCollection('personas')

  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [filterScenarioType, setFilterScenarioType] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [inlineError, setInlineError] = useState('')
  const [showAiModal, setShowAiModal] = useState(false)
  const [aiArchetype, setAiArchetype] = useState('')
  const [aiQty, setAiQty] = useState(8)
  const [aiGenerating, setAiGenerating] = useState(false)
  const [aiResult, setAiResult] = useState(null)
  const perPage = 12

  const API_URL = window.location.hostname === 'localhost'
    ? 'http://localhost:3050'
    : window.location.origin

  if (loading) return <LoadingState label="Carregando cenários…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  const filtered = filterScenarioType ? scenarios.filter(s => s.scenario_type === filterScenarioType) : scenarios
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

  const activePersonas = (personas ?? []).filter(p => p.status === 'active')

  // Gera cenários com IA por arquétipo (catálogo compartilhado D-02) e salva sem persona_id.
  async function generateAiScenarios() {
    if (!aiArchetype) return
    setAiGenerating(true)
    setAiResult(null)
    try {
      const sameArch = scenarios.filter(s => s.archetype === aiArchetype)
      const existingNames = sameArch.map(s => s.scenario_name)
      const response = await fetch(`${API_URL}/api/generate-scenarios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + pb.authStore.token },
        body: JSON.stringify({
          quantity: aiQty,
          archetype: aiArchetype,
          existingScenarios: existingNames,
        })
      })
      if (!response.ok) throw new Error('API error')
      const data = await response.json()

      // CR-03: o SYSTEM_PROMPT emite scenario_type — validar contra o enum antes de persistir.
      // Os enums vêm de ../lib/vehicleSpecGuard (fonte única), não de cópia local.
      const newScenarios = data.scenarios.map((s, i) => ({
        scenario_code: `${aiArchetype.toUpperCase().slice(0,3)}-S${sameArch.length + i + 1}`,
        scenario_name: s.scenario_name,
        scenario_description: s.scenario_description,
        environment_type: s.environment_type || 'outdoor',
        time_of_day: s.time_of_day || 'sunset',
        visual_mood: s.visual_mood || '',
        scenario_type: VALID_SCENARIO_TYPES.includes(s.scenario_type) ? s.scenario_type : '',
        speaker: VALID_SPEAKERS.includes(s.speaker) ? s.speaker : 'main',
        // PF-3C — papel só vale em cena de acompanhante que fala; a API já normaliza,
        // e repetimos aqui porque este map também recebe resposta de provider sem
        // structured output, onde nada garante o formato.
        companion_role: s.scenario_type === 'situational_character' && s.speaker === 'companion'
          && VALID_COMPANION_ROLES.includes(s.companion_role) ? s.companion_role : '',
        categoria_variedade: s.categoria_variedade || '',
        archetype: aiArchetype,
        status: 'active',
        // SEM persona_id — catálogo compartilhado D-02
      }))

      try {
        const CHUNK = 10
        let savedCount = 0
        for (let i = 0; i < newScenarios.length; i += CHUNK) {
          const batch = newScenarios.slice(i, i + CHUNK)
          const results = await Promise.allSettled(batch.map(s => addItem('scenarios', s)))
          savedCount += results.filter(r => r.status === 'fulfilled').length
        }
        refetch()
        setAiResult({ count: savedCount, total: newScenarios.length, cost: data.usage?.estimated_cost })
      } catch (err) {
        setInlineError(mapPbError(err).message)
        refetch()
        setAiResult({ error: err.message })
      }
    } catch (err) {
      setAiResult({ error: err.message })
    }
    setAiGenerating(false)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Scenarios</h1>
          <p className="text-gray-500 text-sm">{scenarios.length} cenários cadastrados</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setAiResult(null); setShowAiModal(true) }} className="btn-secondary flex items-center gap-2 border-brand-yellow/50 text-brand-yellow hover:bg-brand-yellow/10">
            <Sparkles className="w-4 h-4" /> Gerar com IA
          </button>
          <button onClick={() => { setForm(emptyForm); setEditing(null); setShowModal(true) }} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" /> Novo Cenário
          </button>
        </div>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {/* Filter */}
      <div className="mb-4">
        <select className="select-field w-64" value={filterScenarioType} onChange={e => { setFilterScenarioType(e.target.value); setCurrentPage(1) }}>
          <option value="">Todos os tipos</option>
          <option value="solo">Solo</option>
          <option value="situational_character">Com acompanhante</option>
          <option value="family_moment">Momento de família</option>
          <option value="vehicle">Em veículo</option>
          <option value="movement">Movimento/Ação</option>
        </select>
      </div>

      {scenarios.length === 0 && (
        <div>
          <EmptyState
            icon={MapPin}
            heading="Nenhum cenário ainda"
            body='Crie um cenário pelo botão abaixo.'
          />
          <div className="flex justify-center mt-4">
            <button onClick={() => { setForm(emptyForm); setEditing(null); setShowModal(true) }} className="btn-primary flex items-center gap-2">
              <Plus className="w-4 h-4" /> Novo Cenário
            </button>
          </div>
        </div>
      )}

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
            <div className="flex gap-2 text-xs text-gray-500 flex-wrap">
              <span className="px-2 py-0.5 bg-dark-700 rounded">{scenario.environment_type}</span>
              <span className="px-2 py-0.5 bg-dark-700 rounded">{scenario.time_of_day}</span>
              <span className="px-2 py-0.5 bg-dark-700 rounded">{scenario.visual_mood}</span>
              {scenario.categoria_variedade && <span className="px-2 py-0.5 bg-dark-700 rounded text-brand-accent">{scenario.categoria_variedade}</span>}
              {scenario.scenario_type && <span className="text-xs px-2 py-0.5 bg-dark-700 rounded text-gray-300">{scenario.scenario_type}</span>}
              {scenario.speaker === 'companion' && (
                <span className="text-xs px-2 py-0.5 bg-dark-700 rounded text-brand-accent">
                  {scenario.companion_role === 'mother' ? 'mãe' : 'filha'}
                </span>
              )}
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
              <div>
                <label className="label">Arquétipo</label>
                <select className="select-field" value={form.archetype} onChange={e => setForm({...form, archetype: e.target.value})}>
                  <option value="">Nenhum (genérico)</option>
                  {ARCHETYPES.map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Tipo de Cenário</label>
                <select className="select-field" value={form.scenario_type} onChange={e => setForm({...form, scenario_type: e.target.value})}>
                  <option value="">Não classificado</option>
                  <option value="solo">Solo</option>
                  <option value="situational_character">Com acompanhante</option>
                  <option value="family_moment">Momento de família</option>
                  <option value="vehicle">Em veículo</option>
                  <option value="movement">Movimento/Ação</option>
                </select>
              </div>
              <div>
                <label className="label">Quem fala</label>
                <select className="select-field" value={form.speaker || 'main'} onChange={e => setForm({...form, speaker: e.target.value})}>
                  <option value="main">Protagonista</option>
                  <option value="companion">Acompanhante</option>
                </select>
              </div>
              {/* PF-3C — só aparece quando há acompanhante falando: fora disso o campo
                  não significa nada e preenchê-lo mente sobre quem está em quadro. */}
              {form.speaker === 'companion' && (
                <div>
                  <label className="label">Papel do acompanhante</label>
                  <select className="select-field" value={form.companion_role || ''} onChange={e => setForm({...form, companion_role: e.target.value})}>
                    <option value="">Filha (padrão, campo vazio)</option>
                    <option value="daughter">Filha adulta (25-32)</option>
                    <option value="mother">Mãe idosa</option>
                  </select>
                  <p className="text-xs text-gray-500 mt-1">
                    Decide de qual banco de falas a cena pode sortear. Vazio conta como filha.
                  </p>
                </div>
              )}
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
              <div>
                <label className="label">Categoria de Variedade</label>
                <input className="input-field" placeholder="ex: carro, lago, fazenda" value={form.categoria_variedade} onChange={e => setForm({...form, categoria_variedade: e.target.value})} />
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowModal(false)} className="btn-secondary flex-1">Cancelar</button>
              <button onClick={save} className="btn-primary flex-1">Salvar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Gerar com IA */}
      {showAiModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold flex items-center gap-2"><Sparkles className="w-5 h-5 text-brand-yellow" /> Gerar Cenários com IA</h2>
              <button onClick={() => setShowAiModal(false)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>

            {aiResult ? (
              <div className="space-y-4">
                {aiResult.error ? (
                  <div className="bg-red-500/10 text-red-400 rounded-lg p-4 text-sm">❌ {aiResult.error}</div>
                ) : (
                  <div className="bg-brand-green/10 text-brand-green rounded-lg p-4 text-sm">
                    ✅ {aiResult.count} de {aiResult.total ?? aiResult.count} cenário(s) salvos.{aiResult.cost ? ` Custo: ~$${aiResult.cost}` : ''}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button onClick={() => setAiResult(null)} className="btn-secondary">Gerar mais</button>
                  <button onClick={() => setShowAiModal(false)} className="btn-primary">Fechar</button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-gray-400 block mb-1">Arquétipo:</label>
                  <select className="select-field w-full" value={aiArchetype} onChange={e => setAiArchetype(e.target.value)}>
                    <option value="">Selecione o arquétipo…</option>
                    {ARCHETYPES.map(a => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-500 mt-1">A IA gera cenários coerentes com o arquétipo e salva no catálogo compartilhado (sem persona_id).</p>
                </div>

                <div className="flex items-center gap-3">
                  <label className="text-sm text-gray-400">Quantidade:</label>
                  <input type="number" min="1" max="20" className="input-field w-24 text-center" value={aiQty} onChange={e => setAiQty(Number(e.target.value) || 1)} />
                </div>

                <div className="flex gap-3 pt-2">
                  <button onClick={() => setShowAiModal(false)} className="btn-secondary flex-1" disabled={aiGenerating}>Cancelar</button>
                  <button onClick={generateAiScenarios} disabled={aiGenerating || !aiArchetype} className="btn-primary flex-1 flex items-center justify-center gap-2">
                    {aiGenerating ? <><Loader2 className="w-4 h-4 animate-spin" /> Gerando…</> : <><Sparkles className="w-4 h-4" /> Gerar {aiQty}</>}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
