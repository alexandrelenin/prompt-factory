import { useState, useEffect } from 'react'
import { updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import pb from '../lib/pb'
import { ShieldCheck, Loader2 } from 'lucide-react'

export default function AIReviewer() {
  const { data: configs, loading, error, refetch } = useCollection('ai_reviewer_config')
  const { data: providers } = useCollection('ai_providers')

  const config = configs?.[0] ?? null

  const [form, setForm] = useState({
    enabled: false,
    score_threshold: 7,
    max_repetition_days: 7,
    forbidden_words_text: '',
    provider_id: '',
  })
  const [saving, setSaving] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [inlineError, setInlineError] = useState('')
  const [reviewResult, setReviewResult] = useState(null)

  // Sync form when config loads
  useEffect(() => {
    if (!config) return
    setForm({
      enabled: config.enabled ?? false,
      score_threshold: config.score_threshold ?? 7,
      max_repetition_days: config.max_repetition_days ?? 7,
      forbidden_words_text: (config.forbidden_words ?? []).join('\n'),
      provider_id: config.provider_id ?? '',
    })
  }, [config?.id])

  if (loading) return <LoadingState label="Carregando configuração do revisor…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  async function handleSave() {
    if (saving || !config) return
    setInlineError('')
    const forbidden_words = form.forbidden_words_text
      .split('\n')
      .map(w => w.trim())
      .filter(Boolean)
    const payload = {
      enabled: form.enabled,
      score_threshold: Number(form.score_threshold),
      max_repetition_days: Number(form.max_repetition_days),
      forbidden_words,
      provider_id: form.provider_id || null,
    }
    setSaving(true)
    try {
      await updateItem('ai_reviewer_config', config.id, payload)
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
    } finally {
      setSaving(false)
    }
  }

  async function handleReviewPending() {
    if (reviewing) return
    setInlineError('')
    setReviewResult(null)
    setReviewing(true)
    try {
      const res = await fetch('/api/review-pending', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + pb.authStore.token },
      })
      const data = await res.json()
      if (!res.ok) {
        setInlineError(data?.error || 'Erro ao revisar pendentes')
        return
      }
      setReviewResult(data)
      refetch()
    } catch (err) {
      setInlineError(err.message || 'Erro ao conectar ao servidor')
    } finally {
      setReviewing(false)
    }
  }

  // Providers available for review slot
  const reviewProviders = (providers ?? []).filter(
    p => p.generation_type === 'review' || p.generation_type === 'all'
  )

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-brand-primary" />
            Revisor IA
          </h1>
          <p className="text-gray-500 text-sm">
            Configuração do revisor automático de falas e legendas
          </p>
        </div>

        <button
          onClick={handleReviewPending}
          disabled={reviewing || !config?.enabled}
          className="btn-primary flex items-center gap-2 disabled:opacity-50"
          title={!config?.enabled ? 'Revisor desativado — ative para usar' : undefined}
        >
          {reviewing && <Loader2 className="w-4 h-4 animate-spin" />}
          {reviewing ? 'Revisando…' : 'Revisar pendentes'}
        </button>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {reviewResult && (
        <div className="mb-4 p-3 bg-brand-green/10 border border-brand-green/20 rounded-lg text-sm text-brand-green">
          Revisados: {reviewResult.reviewed} | Aprovados: {reviewResult.approved} | Rejeitados: {reviewResult.rejected}
        </div>
      )}

      {!config ? (
        <p className="text-gray-500 text-sm">
          Singleton ai_reviewer_config não encontrado. Execute a migration de seed.
        </p>
      ) : (
        <div className="card max-w-lg space-y-5">
          {/* Toggle enabled */}
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="enabled"
              checked={form.enabled}
              onChange={e => setForm({ ...form, enabled: e.target.checked })}
              className="w-4 h-4 accent-brand-primary"
            />
            <label htmlFor="enabled" className="label mb-0 cursor-pointer">
              Revisor ativo
            </label>
          </div>

          {/* Score threshold */}
          <div>
            <label className="label">Nota mínima para aprovação (0–10)</label>
            <input
              type="number"
              min="0"
              max="10"
              step="1"
              className="input-field w-32"
              value={form.score_threshold}
              onChange={e => setForm({ ...form, score_threshold: e.target.value })}
            />
            <p className="text-xs text-gray-500 mt-1">
              Itens com nota ≥ {form.score_threshold} são aprovados (default: 7)
            </p>
          </div>

          {/* Max repetition days */}
          <div>
            <label className="label">Janela de repetição (dias)</label>
            <input
              type="number"
              min="1"
              max="90"
              step="1"
              className="input-field w-32"
              value={form.max_repetition_days}
              onChange={e => setForm({ ...form, max_repetition_days: e.target.value })}
            />
            <p className="text-xs text-gray-500 mt-1">
              Janela para checar repetição de conteúdo por persona nos últimos {form.max_repetition_days} dias (default: 7)
            </p>
          </div>

          {/* Provider */}
          <div>
            <label className="label">Modelo dedicado para revisão</label>
            <select
              className="select-field"
              value={form.provider_id}
              onChange={e => setForm({ ...form, provider_id: e.target.value })}
            >
              <option value="">— padrão (OpenAI fallback) —</option>
              {reviewProviders.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            {reviewProviders.length === 0 && (
              <p className="text-xs text-gray-500 mt-1">
                Nenhum provider com tipo "review" ou "all" cadastrado.
              </p>
            )}
          </div>

          {/* Forbidden words */}
          <div>
            <label className="label">Palavras proibidas (uma por linha)</label>
            <textarea
              className="input-field font-mono text-sm"
              rows={6}
              placeholder={"puta\nputain\nmierda"}
              value={form.forbidden_words_text}
              onChange={e => setForm({ ...form, forbidden_words_text: e.target.value })}
            />
            <p className="text-xs text-gray-500 mt-1">
              Match com word-boundary + accent-insensitive. "puta" bate em "Púta!" mas não em "disputa".
            </p>
          </div>

          {inlineError && (
            <p className="text-sm text-brand-red">{inlineError}</p>
          )}

          <button
            onClick={handleSave}
            disabled={saving}
            className="btn-primary flex items-center gap-2 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Salvar configuração
          </button>
        </div>
      )}
    </div>
  )
}
