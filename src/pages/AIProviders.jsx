import { useState } from 'react'
import { addItem, updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, X, Cpu, Loader2, RotateCcw, PowerOff } from 'lucide-react'

const GENERATION_TYPE_OPTIONS = ['speeches', 'captions', 'scenarios', 'outfits', 'review', 'all']

const emptyForm = {
  name: '',
  base_url: '',
  model: '',
  env_key_name: '',
  generation_type: 'speeches',
  is_active: false,
}

export default function AIProviders() {
  const { data: providers, loading, error, refetch } = useCollection('ai_providers')
  const { confirm, modal } = useConfirm()
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [inlineError, setInlineError] = useState('')
  const [saving, setSaving] = useState(false)
  const [actionId, setActionId] = useState(null)

  if (loading) return <LoadingState label="Carregando providers…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  function validate() {
    if (!form.name.trim()) return 'Nome é obrigatório'

    const url = form.base_url.trim()
    if (!url) return 'Base URL é obrigatória'
    const isLocalhost = url.includes('localhost') || url.includes('127.0.0.1')
    if (!url.startsWith('https://') && !(isLocalhost && url.startsWith('http://'))) {
      return 'Base URL deve começar com https:// (ou http:// apenas para localhost)'
    }

    if (!form.model.trim()) return 'Modelo é obrigatório'

    const envKey = form.env_key_name.trim()
    if (!envKey) return 'Variável de ambiente da key é obrigatória'
    if (!/^[A-Z][A-Z0-9_]*$/.test(envKey)) {
      return 'Variável de ambiente deve ser UPPERCASE_WITH_UNDERSCORES (ex: OPENAI_API_KEY)'
    }

    return null
  }

  async function save() {
    if (saving) return
    setInlineError('')

    const validationError = validate()
    if (validationError) return setInlineError(validationError)

    const payload = {
      name: form.name.trim(),
      base_url: form.base_url.trim(),
      model: form.model.trim(),
      env_key_name: form.env_key_name.trim(),
      generation_type: form.generation_type,
      is_active: form.is_active,
    }

    setSaving(true)
    try {
      if (editing) await updateItem('ai_providers', editing.id, payload)
      else         await addItem('ai_providers', payload)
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

  function handleEdit(provider) {
    setForm({
      name: provider.name ?? '',
      base_url: provider.base_url ?? '',
      model: provider.model ?? '',
      env_key_name: provider.env_key_name ?? '',
      generation_type: provider.generation_type ?? 'speeches',
      is_active: provider.is_active ?? false,
    })
    setEditing(provider)
    setInlineError('')
    setShowModal(true)
  }

  async function handleDeactivate(id) {
    if (actionId) return
    const ok = await confirm({ message: 'Desativar este provider?' })
    if (!ok) return
    setActionId(id)
    try {
      await updateItem('ai_providers', id, { is_active: false })
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetch()
    } finally {
      setActionId(null)
    }
  }

  async function handleReactivate(id) {
    if (actionId) return
    setActionId(id)
    try {
      await updateItem('ai_providers', id, { is_active: true })
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetch()
    } finally {
      setActionId(null)
    }
  }

  const activeCount = (providers ?? []).filter(p => p.is_active).length
  const sorted = [...(providers ?? [])].sort((a, b) => (a.name || '').localeCompare(b.name || ''))

  function truncateUrl(url, max = 40) {
    if (!url || url.length <= max) return url
    return url.slice(0, max) + '…'
  }

  return (
    <div>
      {modal}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Modelos de IA</h1>
          <p className="text-gray-500 text-sm">
            {(providers ?? []).length} provider(s) cadastrado(s) ({activeCount} ativo(s))
          </p>
        </div>
        <button
          onClick={() => { setForm(emptyForm); setEditing(null); setInlineError(''); setShowModal(true) }}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Novo Provider
        </button>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {(providers ?? []).length === 0 ? (
        <EmptyState
          icon={Cpu}
          heading="Nenhum provider ainda"
          body='Crie um provider pelo botão "Novo Provider".'
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sorted.map(provider => (
            <div key={provider.id} className="card">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-brand-accent" />
                  <span className="text-sm font-semibold text-white">{provider.name}</span>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded ${provider.is_active ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-500 text-gray-400'}`}>
                  {provider.is_active ? 'ativo' : 'inativo'}
                </span>
              </div>

              <p className="text-xs text-gray-400 font-mono mb-1 truncate" title={provider.base_url}>
                {truncateUrl(provider.base_url)}
              </p>
              <p className="text-xs text-gray-300 mb-2">
                <span className="text-gray-500">Modelo:</span> {provider.model}
              </p>

              <div className="mb-2">
                <span className={`text-xs px-2 py-0.5 rounded bg-brand-primary/10 text-brand-primary`}>
                  {provider.generation_type}
                </span>
              </div>

              <p className="text-xs text-gray-500 mb-3">Key: ***</p>

              <div className="flex gap-2 pt-3 border-t border-dark-600">
                <button
                  onClick={() => handleEdit(provider)}
                  className="p-2 hover:bg-dark-600 rounded-lg text-gray-400 hover:text-white"
                  title="Editar"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                {provider.is_active ? (
                  <button
                    onClick={() => handleDeactivate(provider.id)}
                    disabled={!!actionId}
                    className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red disabled:opacity-50"
                    title="Desativar"
                  >
                    {actionId === provider.id
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <PowerOff className="w-4 h-4" />}
                  </button>
                ) : (
                  <button
                    onClick={() => handleReactivate(provider.id)}
                    disabled={!!actionId}
                    className="p-2 hover:bg-brand-green/10 rounded-lg text-gray-400 hover:text-brand-green disabled:opacity-50"
                    title="Reativar"
                  >
                    {actionId === provider.id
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
              <h2 className="text-lg font-bold">{editing ? 'Editar' : 'Novo'} Provider</h2>
              <button onClick={() => { setShowModal(false); setInlineError('') }}>
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="label">Nome</label>
                <input
                  className="input-field"
                  placeholder="OpenRouter"
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Base URL</label>
                <input
                  className="input-field"
                  placeholder="https://api.openai.com/v1"
                  value={form.base_url}
                  onChange={e => setForm({ ...form, base_url: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Modelo</label>
                <input
                  className="input-field"
                  placeholder="gpt-4o-mini"
                  value={form.model}
                  onChange={e => setForm({ ...form, model: e.target.value })}
                />
              </div>
              <div>
                <label className="label">
                  Variável de ambiente da key{' '}
                  <span className="text-gray-500 font-normal">(nome da var, ex: OPENROUTER_API_KEY — nunca o valor)</span>
                </label>
                <input
                  className="input-field"
                  placeholder="OPENAI_API_KEY"
                  value={form.env_key_name}
                  onChange={e => setForm({ ...form, env_key_name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Tipo de geração</label>
                <select
                  className="select-field"
                  value={form.generation_type}
                  onChange={e => setForm({ ...form, generation_type: e.target.value })}
                >
                  {GENERATION_TYPE_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="is_active"
                  checked={form.is_active}
                  onChange={e => setForm({ ...form, is_active: e.target.checked })}
                  className="w-4 h-4 accent-brand-primary"
                />
                <label htmlFor="is_active" className="label mb-0 cursor-pointer">Ativo</label>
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
