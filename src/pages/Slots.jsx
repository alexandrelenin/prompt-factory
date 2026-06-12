import { useState } from 'react'
import { addItem, updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, Trash2, X, Clock, Loader2, RotateCcw } from 'lucide-react'

const emptyForm = { horario: '', label: '', intensities: '', emotion_categories: '', formality: '', status: 'active' }

export default function Slots() {
  const { data: slots, loading, error, refetch } = useCollection('posting_slots')
  const { confirm, modal } = useConfirm()
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [inlineError, setInlineError] = useState('')
  const [saving, setSaving] = useState(false)
  const [actionId, setActionId] = useState(null) // id being deactivated/reactivated

  if (loading) return <LoadingState label="Carregando slots…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  async function save() {
    if (saving) return
    setInlineError('')

    // HH:MM validation
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.horario)) {
      return setInlineError('Horário deve ser HH:MM')
    }

    // intensidades 1..4
    const ints = form.intensities.split(',').map(s => Number(s.trim())).filter(n => !isNaN(n) && n !== 0)
    if (ints.length === 0 || ints.some(n => !Number.isInteger(n) || n < 1 || n > 4)) {
      return setInlineError('Intensidades devem ser inteiros entre 1 e 4')
    }

    // horário duplicado (UX; unique index é a defesa servidor)
    const dup = (slots ?? []).some(s => s.horario === form.horario && (!editing || s.id !== editing.id))
    if (dup) return setInlineError('Já existe um slot com este horário')

    const emotion_categories = form.emotion_categories.split(',').map(s => s.trim()).filter(Boolean)
    if (emotion_categories.length === 0) {
      return setInlineError('Adicione ao menos uma categoria de emoção')
    }

    const payload = {
      horario: form.horario,
      label: form.label,
      intensities: ints,
      emotion_categories,
      formality: form.formality,
      status: form.status,
    }
    setSaving(true)
    try {
      if (editing) await updateItem('posting_slots', editing.id, payload)
      else         await addItem('posting_slots', payload)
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

  function handleEdit(slot) {
    setForm({
      horario: slot.horario ?? '',
      label: slot.label ?? '',
      intensities: Array.isArray(slot.intensities) ? slot.intensities.join(', ') : (slot.intensities ?? ''),
      emotion_categories: Array.isArray(slot.emotion_categories) ? slot.emotion_categories.join(', ') : (slot.emotion_categories ?? ''),
      formality: slot.formality ?? '',
      status: slot.status ?? 'active',
    })
    setEditing(slot)
    setInlineError('')
    setShowModal(true)
  }

  async function handleDeactivate(id) {
    if (actionId) return
    const ok = await confirm({ message: 'Desativar este slot?' })
    if (!ok) return
    setActionId(id)
    try {
      await updateItem('posting_slots', id, { status: 'inactive' })
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetch()
    } finally {
      setActionId(null)
    }
  }

  async function reactivate(id) {
    if (actionId) return
    setActionId(id)
    try {
      await updateItem('posting_slots', id, { status: 'active' })
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetch()
    } finally {
      setActionId(null)
    }
  }

  const activeSlots = (slots ?? []).filter(s => s.status === 'active')
  const sorted = [...(slots ?? [])].sort((a, b) => (a.horario || '').localeCompare(b.horario || ''))

  return (
    <div>
      {modal}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Slots de Publicação</h1>
          <p className="text-gray-500 text-sm">{(slots ?? []).length} slot(s) cadastrado(s) ({activeSlots.length} ativo(s))</p>
        </div>
        <button
          onClick={() => { setForm(emptyForm); setEditing(null); setInlineError(''); setShowModal(true) }}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Novo Slot
        </button>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {(slots ?? []).length === 0 ? (
        <EmptyState
          icon={Clock}
          heading="Nenhum slot ainda"
          body='Crie um slot pelo botão "Novo Slot".'
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sorted.map(slot => (
            <div key={slot.id} className="card">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-brand-accent" />
                  <span className="text-sm font-mono font-bold text-brand-accent">{slot.horario}</span>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded ${slot.status === 'active' ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-500 text-gray-400'}`}>
                  {slot.status}
                </span>
              </div>
              <h3 className="font-semibold mb-2">{slot.label}</h3>
              <div className="flex flex-wrap gap-1 mb-2">
                {(Array.isArray(slot.intensities) ? slot.intensities : []).map(i => (
                  <span key={i} className="text-xs px-2 py-0.5 bg-dark-700 rounded">int {i}</span>
                ))}
              </div>
              <div className="flex flex-wrap gap-1 mb-3">
                {(Array.isArray(slot.emotion_categories) ? slot.emotion_categories : []).map(c => (
                  <span key={c} className="text-xs px-2 py-0.5 bg-brand-primary/10 text-brand-primary rounded">{c}</span>
                ))}
              </div>
              {slot.formality && (
                <p className="text-xs text-gray-400 mb-1">
                  Formalidade: <span className="text-brand-accent font-mono">{slot.formality}</span>
                </p>
              )}
              <div className="flex gap-2 pt-3 border-t border-dark-600">
                <button
                  onClick={() => handleEdit(slot)}
                  className="p-2 hover:bg-dark-600 rounded-lg text-gray-400 hover:text-white"
                  title="Editar"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                {slot.status === 'active' ? (
                  <button
                    onClick={() => handleDeactivate(slot.id)}
                    disabled={!!actionId}
                    className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red disabled:opacity-50"
                    title="Desativar"
                  >
                    {actionId === slot.id
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <Trash2 className="w-4 h-4" />}
                  </button>
                ) : (
                  <button
                    onClick={() => reactivate(slot.id)}
                    disabled={!!actionId}
                    className="p-2 hover:bg-brand-green/10 rounded-lg text-gray-400 hover:text-brand-green disabled:opacity-50"
                    title="Reativar"
                  >
                    {actionId === slot.id
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <RotateCcw className="w-4 h-4" />}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{editing ? 'Editar' : 'Novo'} Slot</h2>
              <button onClick={() => { setShowModal(false); setInlineError('') }}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Horário (HH:MM)</label>
                  <input
                    className="input-field"
                    placeholder="08:00"
                    value={form.horario}
                    onChange={e => setForm({ ...form, horario: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Status</label>
                  <select className="select-field" value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Label</label>
                <input
                  className="input-field"
                  placeholder="08:00 — leve/conexão"
                  value={form.label}
                  onChange={e => setForm({ ...form, label: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Intensidades (1-4, separadas por vírgula)</label>
                <input
                  className="input-field"
                  placeholder="1, 2"
                  value={form.intensities}
                  onChange={e => setForm({ ...form, intensities: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Categorias de emoção (separadas por vírgula)</label>
                <input
                  className="input-field"
                  placeholder="conexão emocional, vulnerabilidade"
                  value={form.emotion_categories}
                  onChange={e => setForm({ ...form, emotion_categories: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Formalidade (filtro de roupa)</label>
                <select
                  className="select-field"
                  value={form.formality}
                  onChange={e => setForm({ ...form, formality: e.target.value })}
                >
                  <option value="">— (sem filtro)</option>
                  <option value="casual">casual</option>
                  <option value="smart-casual">smart-casual</option>
                  <option value="formal">formal</option>
                  <option value="black-tie">black-tie</option>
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
