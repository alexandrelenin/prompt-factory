import { useState, useEffect } from 'react'
import { updateItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Save, RotateCcw, Loader2, Bot } from 'lucide-react'

export default function AIPrompts() {
  const { data, loading, error, refetch } = useCollection('ai_prompts')

  // localContents: { [id]: string } — inicializado quando data chegar
  const [localContents, setLocalContents] = useState({})
  const [saving, setSaving] = useState({})       // { [id]: boolean }
  const [inlineErrors, setInlineErrors] = useState({}) // { [id]: string }
  const [restoringId, setRestoringId] = useState(null)

  useEffect(() => {
    if (!data) return
    setLocalContents(prev => {
      const next = { ...prev }
      for (const rec of data) {
        if (!(rec.id in next)) {
          next[rec.id] = rec.content ?? ''
        }
      }
      return next
    })
  }, [data])

  if (loading) return <LoadingState label="Carregando prompts…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  async function handleSave(rec) {
    if (saving[rec.id]) return
    setSaving(prev => ({ ...prev, [rec.id]: true }))
    setInlineErrors(prev => ({ ...prev, [rec.id]: '' }))
    try {
      await updateItem('ai_prompts', rec.id, { content: localContents[rec.id] ?? '' })
      refetch()
    } catch (err) {
      setInlineErrors(prev => ({ ...prev, [rec.id]: mapPbError(err).message }))
    } finally {
      setSaving(prev => ({ ...prev, [rec.id]: false }))
    }
  }

  async function handleRestore(rec) {
    if (saving[rec.id] || restoringId === rec.id) return
    const ok = window.confirm('Restaurar o prompt padrão de fábrica?')
    if (!ok) return
    setRestoringId(rec.id)
    setInlineErrors(prev => ({ ...prev, [rec.id]: '' }))
    try {
      await updateItem('ai_prompts', rec.id, { content: '' })
      setLocalContents(prev => ({ ...prev, [rec.id]: '' }))
      refetch()
    } catch (err) {
      setInlineErrors(prev => ({ ...prev, [rec.id]: mapPbError(err).message }))
    } finally {
      setRestoringId(null)
    }
  }

  // veo3_template is a manual-reference placeholder — nothing in the app reads it
  // (server.js only consumes speeches/captions/scenarios/outfits; the real Flow
  // Agent Instructions come from the BulkGenerator button). Hide it from the editor.
  const records = (data ?? []).filter(rec => rec.key !== 'veo3_template')

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Prompts IA</h1>
        <p className="text-gray-500 text-sm mt-1">
          {records.length} prompts editáveis — alterações refletem em até 60s
        </p>
      </div>

      {records.length === 0 ? (
        <EmptyState
          icon={Bot}
          heading="Nenhum prompt cadastrado"
          body="A collection ai_prompts está vazia. Execute o seed do Phase 26."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {records.map(rec => (
            <div key={rec.id} className="card">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-semibold">{rec.label}</h3>
                <span className="font-mono text-xs text-brand-accent bg-dark-700 px-2 py-0.5 rounded">
                  {rec.key}
                </span>
              </div>

              <textarea
                className="input-field w-full mt-2"
                rows={8}
                value={localContents[rec.id] ?? ''}
                placeholder={rec.default_content}
                onChange={e =>
                  setLocalContents(prev => ({ ...prev, [rec.id]: e.target.value }))
                }
              />

              <div className="flex gap-2 mt-3 pt-3 border-t border-dark-600">
                <button
                  onClick={() => handleSave(rec)}
                  disabled={saving[rec.id]}
                  className="btn-primary flex items-center gap-2 disabled:opacity-50"
                >
                  {saving[rec.id]
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <Save className="w-4 h-4" />}
                  Salvar
                </button>

                <button
                  onClick={() => handleRestore(rec)}
                  disabled={!!(saving[rec.id] || restoringId === rec.id)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:text-brand-yellow hover:bg-brand-yellow/10 transition-colors disabled:opacity-50"
                >
                  {restoringId === rec.id
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <RotateCcw className="w-4 h-4" />}
                  Restaurar Padrão
                </button>
              </div>

              {inlineErrors[rec.id] && (
                <p className="text-sm text-brand-red mt-2">{inlineErrors[rec.id]}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
