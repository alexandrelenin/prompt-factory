import { useState } from 'react'
import pb from '../lib/pb'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, Trash2, X, Shirt, Sparkles, Loader2 } from 'lucide-react'

const ARCHETYPES = [
  "rancheiro","magnata","capitao","medico","vinhateiro",
  "escritor","bombeiro","chef","musico","carpinteiro","arquiteto"
]

const emptyForm = {
  persona_id: '', outfit_code: '', outfit_description: '',
  color_palette: '', style: '', dress_code: '', status: 'active'
}

export default function Outfits() {
  const { data: outfits, loading, error, refetch } = useCollection('outfits')
  const { data: personas } = useCollection('personas')
  const { confirm, modal } = useConfirm()

  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [inlineError, setInlineError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [archFilter, setArchFilter] = useState('')
  const [showAiModal, setShowAiModal] = useState(false)
  const [aiArchetype, setAiArchetype] = useState('')
  const [aiQty, setAiQty] = useState(6)
  const [aiGenerating, setAiGenerating] = useState(false)
  const [aiResult, setAiResult] = useState(null)

  const API_URL = window.location.hostname === 'localhost'
    ? 'http://localhost:3050'
    : window.location.origin

  if (loading) return <LoadingState label="Carregando outfits…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  const shown = archFilter ? outfits.filter(o => o.archetype === archFilter) : outfits

  async function save() {
    if (!form.outfit_code || !form.outfit_description) return
    if (saving) return
    setSaving(true)
    try {
      const payload = {
        persona_id: form.persona_id,
        outfit_code: form.outfit_code,
        outfit_description: form.outfit_description,
        color_palette: form.color_palette,
        style: form.style,
        dress_code: form.dress_code,
        status: form.status,
      }
      if (editing) await updateItem('outfits', editing.id, payload)
      else         await addItem('outfits', payload)
      refetch()
      setShowModal(false)
      setEditing(null)
      setForm(emptyForm)
      setInlineError('')
    } catch (err) {
      setInlineError(mapPbError(err).message)
    } finally {
      setSaving(false)
    }
  }

  function handleEdit(outfit) {
    setForm({
      persona_id: outfit.persona_id ?? '',
      outfit_code: outfit.outfit_code ?? '',
      outfit_description: outfit.outfit_description ?? '',
      color_palette: outfit.color_palette ?? '',
      style: outfit.style ?? '',
      dress_code: outfit.dress_code ?? '',
      status: outfit.status ?? 'active',
    })
    setEditing(outfit)
    setInlineError('')
    setShowModal(true)
  }

  async function handleDelete(outfit) {
    if (deleting) return
    const ok = await confirm({ message: 'Deletar esta roupa?', danger: true })
    if (!ok) return
    setDeleting(outfit.id)
    try {
      await deleteItem('outfits', outfit.id)
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
    } finally {
      setDeleting(null)
    }
  }

  // Gera outfits com IA por arquétipo (catálogo compartilhado D-02) e salva sem persona_id.
  async function generateAiOutfits() {
    if (!aiArchetype) return
    setAiGenerating(true)
    setAiResult(null)
    try {
      const sameArch = outfits.filter(o => o.archetype === aiArchetype)
      const existingDescriptions = sameArch.map(o => o.outfit_description)
      const response = await fetch(`${API_URL}/api/generate-outfits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + pb.authStore.token },
        body: JSON.stringify({
          quantity: aiQty,
          archetype: aiArchetype,
          existingOutfits: existingDescriptions,
        })
      })
      if (!response.ok) throw new Error('API error')
      const data = await response.json()
      const newOutfits = data.items.map((o, i) => ({
        outfit_code: `${aiArchetype.toUpperCase().slice(0,3)}-O${sameArch.length + i + 1}`,
        outfit_description: o.outfit_description,
        color_palette: o.color_palette || '',
        style: o.style || '',
        archetype: aiArchetype,
        status: 'active',
        // NO persona_id — shared catalog (D-02); NO owner — removed from OWNED
      }))
      try {
        await Promise.all(newOutfits.map(o => addItem('outfits', o)))
        refetch()
        setAiResult({ count: newOutfits.length, cost: data.usage?.estimated_cost })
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
      {modal}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Outfits</h1>
          <p className="text-gray-500 text-sm">{outfits.length} roupas cadastradas</p>
        </div>
        <div className="flex gap-2 items-center">
          <select
            className="select-field"
            value={archFilter}
            onChange={e => setArchFilter(e.target.value)}
          >
            <option value="">Todos os arquétipos</option>
            {ARCHETYPES.map(a => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
          <button onClick={() => { setAiResult(null); setShowAiModal(true) }} className="btn-secondary flex items-center gap-2 border-brand-yellow/50 text-brand-yellow hover:bg-brand-yellow/10">
            <Sparkles className="w-4 h-4" /> Gerar com IA
          </button>
          <button onClick={() => { setForm(emptyForm); setEditing(null); setInlineError(''); setShowModal(true) }} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" /> Nova Roupa
          </button>
        </div>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {shown.length === 0 ? (
        <EmptyState
          icon={Shirt}
          heading={archFilter ? `Nenhum outfit para o arquétipo "${archFilter}"` : "Nenhum outfit ainda"}
          body={archFilter ? 'Limpe o filtro ou gere outfits com IA para este arquétipo.' : 'Crie um outfit pelo botão "Nova Roupa" acima.'}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shown.map(outfit => {
            const persona = personas?.find(p => p.id === outfit.persona_id)
            return (
              <div key={outfit.id} className="card">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Shirt className="w-4 h-4 text-brand-yellow" />
                    <span className="text-xs font-mono text-brand-yellow">{outfit.outfit_code}</span>
                    {outfit.archetype && (
                      <span className="text-xs px-2 py-0.5 bg-brand-primary/10 text-brand-primary rounded">{outfit.archetype}</span>
                    )}
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded ${outfit.status === 'active' ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-500 text-gray-400'}`}>
                    {outfit.status}
                  </span>
                </div>
                <p className="text-sm text-gray-300 mb-2">{outfit.outfit_description}</p>
                <div className="flex gap-2 text-xs text-gray-500">
                  {outfit.color_palette && <span className="px-2 py-0.5 bg-dark-700 rounded">{outfit.color_palette}</span>}
                  {outfit.style && <span className="px-2 py-0.5 bg-dark-700 rounded">{outfit.style}</span>}
                  {outfit.dress_code && <span className="px-2 py-0.5 bg-dark-700 rounded text-brand-yellow">{outfit.dress_code}</span>}
                </div>
                {persona && <p className="text-xs text-gray-500 mt-2">Persona: {persona.persona_name}</p>}
                <div className="flex gap-2 mt-3 pt-3 border-t border-dark-600">
                  <button onClick={() => handleEdit(outfit)} className="p-2 hover:bg-dark-600 rounded-lg text-gray-400 hover:text-white"><Edit2 className="w-4 h-4" /></button>
                  <button
                    onClick={() => handleDelete(outfit)}
                    disabled={deleting === outfit.id}
                    className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red disabled:opacity-50"
                  >
                    {deleting === outfit.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal Gerar com IA */}
      {showAiModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold flex items-center gap-2"><Sparkles className="w-5 h-5 text-brand-yellow" /> Gerar Outfits com IA</h2>
              <button onClick={() => setShowAiModal(false)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>

            {aiResult ? (
              <div className="space-y-4">
                {aiResult.error ? (
                  <div className="bg-red-500/10 text-red-400 rounded-lg p-4 text-sm">❌ {aiResult.error}</div>
                ) : (
                  <div className="bg-brand-green/10 text-brand-green rounded-lg p-4 text-sm">
                    ✅ {aiResult.count} outfit(s) gerado(s) e salvo(s).{aiResult.cost ? ` Custo: ~$${aiResult.cost}` : ''}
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
                  <p className="text-xs text-gray-500 mt-1">A IA gera outfits coerentes com o arquétipo e salva no catálogo compartilhado (sem persona_id).</p>
                </div>

                <div className="flex items-center gap-3">
                  <label className="text-sm text-gray-400">Quantidade:</label>
                  <input type="number" min="1" max="20" className="input-field w-24 text-center" value={aiQty} onChange={e => setAiQty(Number(e.target.value) || 1)} />
                </div>

                <div className="flex gap-3 pt-2">
                  <button onClick={() => setShowAiModal(false)} className="btn-secondary flex-1" disabled={aiGenerating}>Cancelar</button>
                  <button onClick={generateAiOutfits} disabled={aiGenerating || !aiArchetype} className="btn-primary flex-1 flex items-center justify-center gap-2">
                    {aiGenerating ? <><Loader2 className="w-4 h-4 animate-spin" /> Gerando…</> : <><Sparkles className="w-4 h-4" /> Gerar {aiQty}</>}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal criar/editar */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{editing ? 'Editar' : 'Nova'} Roupa</h2>
              <button onClick={() => { setShowModal(false); setInlineError('') }}><X className="w-5 h-5 text-gray-400" /></button>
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
                <label className="label">Dress Code</label>
                <select className="select-field" value={form.dress_code} onChange={e => setForm({...form, dress_code: e.target.value})}>
                  <option value="">— não definido —</option>
                  <option value="casual">casual</option>
                  <option value="smart-casual">smart-casual</option>
                  <option value="formal">formal</option>
                  <option value="black-tie">black-tie</option>
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select className="select-field" value={form.status} onChange={e => setForm({...form, status: e.target.value})}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              {inlineError && <p className="text-sm text-brand-red">{inlineError}</p>}
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => { setShowModal(false); setInlineError('') }} className="btn-secondary flex-1" disabled={saving}>Cancelar</button>
              <button onClick={save} disabled={saving} className="btn-primary flex-1 flex items-center justify-center gap-2">
                {saving ? <><Loader2 className="w-4 h-4 animate-spin" /> Salvando…</> : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
