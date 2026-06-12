import { useState } from 'react'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { buildCharacterPrompt } from '../lib/promptEngine'
import { copyToClipboard } from '../lib/exportUtils'
import { Plus, Edit2, Trash2, X, User, Clapperboard, CheckCircle, Loader2 } from 'lucide-react'

const emptyForm = {
  persona_name: '', persona_code: '', age: '', nationality: '', appearance: '',
  hair: '', beard: '', eyes: '', body: '', skin_texture: '',
  emotional_energy: '', voice_style: '', personality_rules: '', negative_rules: '',
  flow_character_handle: '', status: 'active'
}

export default function Personas() {
  const { data: personas, loading, error, refetch } = useCollection('personas')
  const { confirm, modal } = useConfirm()

  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [inlineError, setInlineError] = useState('')
  const [copiedId, setCopiedId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  function handleCopyCharacter(persona) {
    copyToClipboard(buildCharacterPrompt(persona))
    setCopiedId(persona.id)
    setTimeout(() => setCopiedId(prev => (prev === persona.id ? null : prev)), 4000)
  }

  if (loading) return <LoadingState label="Carregando personas…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  async function save() {
    if (saving) return
    if (!form.persona_name || !form.persona_code) return
    const payload = {
      persona_name: form.persona_name,
      persona_code: form.persona_code,
      age: parseInt(form.age) || 0,
      nationality: form.nationality,
      appearance: form.appearance,
      hair: form.hair,
      beard: form.beard,
      eyes: form.eyes,
      body: form.body,
      skin_texture: form.skin_texture,
      emotional_energy: form.emotional_energy,
      voice_style: form.voice_style,
      personality_rules: form.personality_rules,
      negative_rules: form.negative_rules,
      flow_character_handle: form.flow_character_handle,
      status: form.status,
    }
    setSaving(true)
    try {
      if (editing) await updateItem('personas', editing.id, payload)
      else         await addItem('personas', payload)
      refetch()
      setShowModal(false)
      setEditing(null)
      setForm(emptyForm)
    } catch (err) {
      setInlineError(mapPbError(err).message)
    } finally {
      setSaving(false)
    }
  }

  function handleEdit(persona) {
    setForm({
      persona_name: persona.persona_name ?? '',
      persona_code: persona.persona_code ?? '',
      age: persona.age ?? '',
      nationality: persona.nationality ?? '',
      appearance: persona.appearance ?? '',
      hair: persona.hair ?? '',
      beard: persona.beard ?? '',
      eyes: persona.eyes ?? '',
      body: persona.body ?? '',
      skin_texture: persona.skin_texture ?? '',
      emotional_energy: persona.emotional_energy ?? '',
      voice_style: persona.voice_style ?? '',
      personality_rules: persona.personality_rules ?? '',
      negative_rules: persona.negative_rules ?? '',
      flow_character_handle: persona.flow_character_handle ?? '',
      status: persona.status ?? 'active',
    })
    setEditing(persona)
    setInlineError('')
    setShowModal(true)
  }

  async function handleDelete(id) {
    if (deletingId) return
    const ok = await confirm({ message: 'Deletar esta persona?', danger: true })
    if (!ok) return
    setDeletingId(id)
    try {
      await deleteItem('personas', id)
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetch()
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div>
      {modal}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Personas</h1>
          <p className="text-gray-500 text-sm">{personas.length} personas cadastradas</p>
        </div>
        <button
          onClick={() => { setForm(emptyForm); setEditing(null); setInlineError(''); setShowModal(true) }}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Nova Persona
        </button>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {personas.length === 0 ? (
        <EmptyState
          icon={User}
          heading="Nenhuma persona ainda"
          body='Crie uma persona pelo botão "Nova Persona" acima.'
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {personas.map(persona => (
            <div key={persona.id} className="card">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-brand-primary/10">
                    <User className="w-5 h-5 text-brand-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold">{persona.persona_name}</h3>
                    <p className="text-xs text-gray-500">{persona.persona_code} · {persona.age}y · {persona.nationality}</p>
                  </div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded ${persona.status === 'active' ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-500 text-gray-400'}`}>
                  {persona.status}
                </span>
              </div>
              <div className="text-sm text-gray-400 space-y-1">
                <p className="line-clamp-2">{persona.appearance}</p>
                <p><span className="text-gray-500">Cabelo:</span> {persona.hair?.substring(0, 80)}...</p>
                <p><span className="text-gray-500">Olhos:</span> {persona.eyes}</p>
                <p><span className="text-gray-500">Energia:</span> {persona.emotional_energy}</p>
              </div>
              <div className="flex items-center gap-2 mt-4 pt-3 border-t border-dark-600">
                <button
                  onClick={() => handleCopyCharacter(persona)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition ${copiedId === persona.id ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-700 text-gray-300 hover:text-white'}`}
                  title="Copiar prompt para criar o Character no Google Flow"
                >
                  {copiedId === persona.id ? <CheckCircle className="w-4 h-4" /> : <Clapperboard className="w-4 h-4" />}
                  {copiedId === persona.id ? 'Copiado!' : 'Personagem Flow'}
                </button>
                <div className="ml-auto flex gap-2">
                  <button
                    onClick={() => handleEdit(persona)}
                    className="p-2 hover:bg-dark-600 rounded-lg text-gray-400 hover:text-white"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(persona.id)}
                    disabled={!!deletingId}
                    className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red disabled:opacity-50"
                  >
                    {deletingId === persona.id
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <Trash2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              {copiedId === persona.id && (
                <p className="mt-2 text-xs text-gray-400">
                  Cole no <span className="text-gray-300">"Describe your character"</span> do Flow (fundo neutro, sem cena/roupa).
                  {persona.voice_style && <> · Voz sugerida: <span className="text-brand-accent">{persona.voice_style}</span></>}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-start justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-2xl p-6 my-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{editing ? 'Editar' : 'Nova'} Persona</h2>
              <button onClick={() => { setShowModal(false); setInlineError('') }}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label">Nome</label>
                  <input className="input-field" value={form.persona_name} onChange={e => setForm({...form, persona_name: e.target.value})} />
                </div>
                <div>
                  <label className="label">Persona ID</label>
                  <input className="input-field" placeholder="P01" value={form.persona_code} onChange={e => setForm({...form, persona_code: e.target.value})} />
                </div>
                <div>
                  <label className="label">Idade</label>
                  <input type="number" className="input-field" value={form.age} onChange={e => setForm({...form, age: e.target.value})} />
                </div>
              </div>
              <div>
                <label className="label">Nacionalidade</label>
                <input className="input-field" value={form.nationality} onChange={e => setForm({...form, nationality: e.target.value})} />
              </div>
              <div>
                <label className="label">Aparência (descrição geral)</label>
                <textarea className="input-field h-20" value={form.appearance} onChange={e => setForm({...form, appearance: e.target.value})} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Cabelo</label>
                  <textarea className="input-field h-16" value={form.hair} onChange={e => setForm({...form, hair: e.target.value})} />
                </div>
                <div>
                  <label className="label">Barba</label>
                  <textarea className="input-field h-16" value={form.beard} onChange={e => setForm({...form, beard: e.target.value})} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Olhos</label>
                  <input className="input-field" value={form.eyes} onChange={e => setForm({...form, eyes: e.target.value})} />
                </div>
                <div>
                  <label className="label">Corpo</label>
                  <textarea className="input-field h-16" value={form.body} onChange={e => setForm({...form, body: e.target.value})} />
                </div>
              </div>
              <div>
                <label className="label">Textura da Pele</label>
                <textarea className="input-field h-16" value={form.skin_texture} onChange={e => setForm({...form, skin_texture: e.target.value})} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Energia Emocional</label>
                  <input className="input-field" value={form.emotional_energy} onChange={e => setForm({...form, emotional_energy: e.target.value})} />
                </div>
                <div>
                  <label className="label">Estilo de Voz</label>
                  <input className="input-field" value={form.voice_style} onChange={e => setForm({...form, voice_style: e.target.value})} />
                </div>
              </div>
              <div>
                <label className="label">Regras de Personalidade</label>
                <textarea className="input-field h-16" value={form.personality_rules} onChange={e => setForm({...form, personality_rules: e.target.value})} />
              </div>
              <div>
                <label className="label">Regras Negativas (Never...)</label>
                <textarea className="input-field h-16" value={form.negative_rules} onChange={e => setForm({...form, negative_rules: e.target.value})} />
              </div>
              <div>
                <label className="label">Flow Character (@handle) — opcional</label>
                <input className="input-field" placeholder="Nome exato do Character no Flow (ex: Mateo)" value={form.flow_character_handle} onChange={e => setForm({...form, flow_character_handle: e.target.value})} />
                <p className="text-xs text-gray-500 mt-1">Preenchido → o prompt usa <span className="text-brand-accent">@{form.flow_character_handle || 'nome'}</span> em vez da descrição. Vazio → prompt completo.</p>
              </div>
              <div>
                <label className="label">Status</label>
                <select className="select-field" value={form.status} onChange={e => setForm({...form, status: e.target.value})}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
            {inlineError && (
              <p className="text-sm text-brand-red mt-3">{inlineError}</p>
            )}
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => { setShowModal(false); setInlineError('') }}
                className="btn-secondary flex-1"
              >
                Cancelar
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="btn-primary flex-1 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
