import { useState } from 'react'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, Trash2, X, FileOutput, Loader2, Star } from 'lucide-react'
import { EXPORT_PARTS } from '../lib/exportUtils'

// Canonical part order — single source of truth in exportUtils (WR-01).
// Diverging from EXPORT_PARTS reorders speech/caption/outfit/technical_spec and
// breaks the EXPORT-07 parity the default template is supposed to preserve.
const PART_KEYS = EXPORT_PARTS

const PART_LABELS = {
  page_name: 'Nome da Página',
  slot: 'Horário do Slot',
  separator: 'Separador / Aparência',
  scene: 'Cena (cenário)',
  speech: 'Fala',
  caption: 'Legenda',
  outfit: 'Roupa',
  technical_spec: 'Technical Spec',
}

const emptyForm = {
  name: '',
  parts: PART_KEYS.map(key => ({ key, enabled: true })),
}

export default function ExportTemplates() {
  const { data: templates, loading, error, refetch } = useCollection('export_templates')
  const { confirm, modal } = useConfirm()
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [inlineError, setInlineError] = useState('')
  const [saving, setSaving] = useState(false)
  const [settingDefaultId, setSettingDefaultId] = useState(null)

  if (loading) return <LoadingState label="Carregando templates…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  function openNew() {
    setForm(emptyForm)
    setEditing(null)
    setInlineError('')
    setShowModal(true)
  }

  function openEdit(template) {
    // Rebuild parts from record, filling missing keys at the end
    const existingKeys = (template.parts ?? []).map(p => p.key)
    const missingKeys = PART_KEYS.filter(k => !existingKeys.includes(k))
    const parts = [
      ...(template.parts ?? []).map(p => ({ key: p.key, enabled: !!p.enabled })),
      ...missingKeys.map(k => ({ key: k, enabled: false })),
    ]
    setForm({ name: template.name ?? '', parts })
    setEditing(template)
    setInlineError('')
    setShowModal(true)
  }

  function togglePart(index) {
    const newParts = form.parts.map((p, i) =>
      i === index ? { ...p, enabled: !p.enabled } : p
    )
    setForm({ ...form, parts: newParts })
  }

  function movePartUp(index) {
    if (index === 0) return
    const newParts = [...form.parts]
    ;[newParts[index - 1], newParts[index]] = [newParts[index], newParts[index - 1]]
    setForm({ ...form, parts: newParts })
  }

  function movePartDown(index) {
    if (index === form.parts.length - 1) return
    const newParts = [...form.parts]
    ;[newParts[index], newParts[index + 1]] = [newParts[index + 1], newParts[index]]
    setForm({ ...form, parts: newParts })
  }

  async function save() {
    if (saving) return
    setInlineError('')

    if (!form.name.trim()) {
      return setInlineError('Nome é obrigatório')
    }

    const enabledCount = form.parts.filter(p => p.enabled).length
    if (enabledCount === 0) {
      return setInlineError('Habilite ao menos uma parte')
    }

    const payload = {
      name: form.name.trim(),
      parts: form.parts,
    }

    setSaving(true)
    try {
      if (editing) {
        await updateItem('export_templates', editing.id, payload)
      } else {
        await addItem('export_templates', payload)
      }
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

  async function setDefault(template) {
    if (settingDefaultId) return
    setSettingDefaultId(template.id)
    try {
      // WR-02: set the new default FIRST, then clear the others. A failure between
      // the two steps then leaves TWO defaults (recoverable — the -is_default,name
      // sort still resolves one) instead of ZERO, which the old clear-then-set
      // order produced whenever step 2 failed.
      await updateItem('export_templates', template.id, { is_default: true })
      const othersWithDefault = (templates ?? []).filter(
        t => t.id !== template.id && t.is_default
      )
      if (othersWithDefault.length > 0) {
        await Promise.all(
          othersWithDefault.map(t =>
            updateItem('export_templates', t.id, { is_default: false })
          )
        )
      }
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetch()  // WR-02: resync the UI with actual server state after a partial failure
    } finally {
      setSettingDefaultId(null)
    }
  }

  async function handleDelete(id) {
    const ok = await confirm({ message: 'Remover este template de exportação?' })
    if (!ok) return
    try {
      await deleteItem('export_templates', id)
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
    }
  }

  return (
    <div>
      {modal}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Templates de Exportação</h1>
          <p className="text-gray-500 text-sm">
            {(templates ?? []).length} template(s) cadastrado(s)
          </p>
        </div>
        <button onClick={openNew} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> Novo Template
        </button>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {(templates ?? []).length === 0 ? (
        <EmptyState
          icon={FileOutput}
          heading="Nenhum template ainda"
          body='Crie um template pelo botão "Novo Template".'
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(templates ?? []).map(template => {
            const enabledParts = (template.parts ?? []).filter(p => p.enabled)
            return (
              <div key={template.id} className="card">
                <div className="flex items-start justify-between mb-2">
                  <h3 className="font-semibold flex items-center gap-2">
                    {template.name}
                    {template.is_default && (
                      <span className="text-xs px-2 py-0.5 rounded bg-brand-primary/10 text-brand-primary">
                        Padrão
                      </span>
                    )}
                  </h3>
                </div>

                <div className="flex flex-wrap gap-1 mb-4">
                  {enabledParts.map(p => (
                    <span
                      key={p.key}
                      className="text-xs px-2 py-0.5 bg-dark-700 rounded"
                    >
                      {PART_LABELS[p.key] ?? p.key}
                    </span>
                  ))}
                  {enabledParts.length === 0 && (
                    <span className="text-xs text-gray-500">Nenhuma parte habilitada</span>
                  )}
                </div>

                <div className="flex gap-2 pt-3 border-t border-dark-600">
                  <button
                    onClick={() => openEdit(template)}
                    className="p-2 hover:bg-dark-600 rounded-lg text-gray-400 hover:text-white"
                    title="Editar"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  {!template.is_default && (
                    <button
                      onClick={() => setDefault(template)}
                      disabled={!!settingDefaultId}
                      className="p-2 hover:bg-brand-primary/10 rounded-lg text-gray-400 hover:text-brand-primary disabled:opacity-50 flex items-center gap-1 text-xs"
                      title="Marcar como padrão"
                    >
                      {settingDefaultId === template.id
                        ? <Loader2 className="w-4 h-4 animate-spin" />
                        : <Star className="w-4 h-4" />}
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(template.id)}
                    className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red"
                    title="Remover"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">
                {editing ? 'Editar' : 'Novo'} Template
              </h2>
              <button
                onClick={() => { setShowModal(false); setInlineError('') }}
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="label">Nome do template</label>
                <input
                  className="input-field"
                  placeholder="Ex: Completo, Sem Legenda, Só Cena…"
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                />
              </div>

              <div>
                <label className="label">Partes (arraste ↑↓ para reordenar)</label>
                <div className="space-y-1 mt-1">
                  {form.parts.map((part, index) => (
                    <div
                      key={part.key}
                      className="flex items-center gap-2 bg-dark-700 rounded-lg px-3 py-2"
                    >
                      <input
                        type="checkbox"
                        id={`part-${part.key}`}
                        checked={part.enabled}
                        onChange={() => togglePart(index)}
                        className="accent-brand-primary"
                      />
                      <label
                        htmlFor={`part-${part.key}`}
                        className={`flex-1 text-sm cursor-pointer ${
                          part.enabled ? 'text-white' : 'text-gray-500'
                        }`}
                      >
                        {PART_LABELS[part.key] ?? part.key}
                      </label>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => movePartUp(index)}
                          disabled={index === 0}
                          className="p-1 rounded text-gray-400 hover:text-white hover:bg-dark-600 disabled:opacity-30 disabled:cursor-not-allowed text-xs"
                          title="Mover para cima"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => movePartDown(index)}
                          disabled={index === form.parts.length - 1}
                          className="p-1 rounded text-gray-400 hover:text-white hover:bg-dark-600 disabled:opacity-30 disabled:cursor-not-allowed text-xs"
                          title="Mover para baixo"
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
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
