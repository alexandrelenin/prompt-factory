import { useState, useMemo, useEffect } from 'react'
import { updateItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { copyToClipboard, exportAsMarkdown, exportAllAsMarkdown, renderTemplate } from '../lib/exportUtils'
import useExportTemplates from '../lib/useExportTemplates'
import { Copy, Download, CheckCircle, Trash2, Eye, X, Sparkles, Clock } from 'lucide-react'

const STATUS_COLORS = {
  generated: 'bg-brand-primary/10 text-brand-primary',
  video_ready: 'bg-brand-yellow/10 text-brand-yellow',
  posted: 'bg-brand-green/10 text-brand-green',
  rejected: 'bg-brand-red/10 text-brand-red'
}

const STATUS_LABELS = {
  generated: 'Gerado',
  video_ready: 'Vídeo Pronto',
  posted: 'Postado',
  rejected: 'Rejeitado'
}

/**
 * getReviewerBadge — derive reviewer badge props from a generated_prompt record (D-07).
 * reviewer state is orthogonal to the production `status` field — do NOT extend STATUS_COLORS.
 *
 * Discriminator: reviewer_reason emptiness (robust against PB zero-values).
 * Pre-existing records have reviewer_score=0 (NumberField zero-value) and reviewer_pass=false
 * (BoolField zero-value), so null checks on those fields match nothing. After any review,
 * reviewer_reason is always set: either the LLM reason or "palavra proibida: X".
 *
 * States:
 *  - não revisado: reviewer_reason is empty/missing
 *  - palavra proibida: reviewer_reason non-empty && reviewer_pass===false && /^palavra proibida/i
 *  - aprovado: reviewer_pass===true (reviewer_reason non-empty)
 *  - rejeitado por LLM: reviewer_reason non-empty && reviewer_pass===false && not forbidden
 */
function getReviewerBadge(prompt) {
  if (!prompt.reviewer_reason) {
    // Não revisado — caller mostra indicador sutil
    return null
  }
  if (prompt.reviewer_pass === false && /^palavra proibida/i.test(prompt.reviewer_reason)) {
    // Palavra proibida — reprovação determinística sem nota de LLM (D-06)
    return { label: 'Proibida', color: 'bg-brand-red/10 text-brand-red', reason: prompt.reviewer_reason }
  }
  if (prompt.reviewer_pass) {
    return {
      label: `Aprovado (${prompt.reviewer_score}/10)`,
      color: 'bg-brand-green/10 text-brand-green',
      reason: null,
    }
  }
  return {
    label: `Rejeitado (${prompt.reviewer_score}/10)`,
    color: 'bg-brand-red/10 text-brand-red',
    reason: prompt.reviewer_reason,
  }
}

// D-09-03: PB returns dates as "2026-05-27 00:00:00.000Z" (space-separated, not ISO T-format).
// new Date("2026-05-27 00:00:00.000Z") parses correctly in V8 but formatDatePb ensures safety.
function formatDatePb(dateStr) {
  if (!dateStr) return '—'
  // Normalize PB's space-separated format to ISO 8601 for cross-browser safety
  const iso = dateStr.replace(' ', 'T')
  const d = new Date(iso)
  if (isNaN(d.getTime())) return dateStr
  return d.toLocaleString('pt-BR')
}

export default function GeneratedPrompts() {
  // 3 useCollection hooks: primary drives loading/error guards; pages + personas are auxiliary (non-fatal)
  const { data: prompts, loading, error, refetch } = useCollection('generated_prompts')
  const { data: pages } = useCollection('pages')
  const { data: personas } = useCollection('personas')
  const { data: speeches } = useCollection('speeches')
  const { confirm, modal } = useConfirm()

  // Phase 29: export templates
  const { templates: exportTemplates, defaultTemplate } = useExportTemplates()
  const [selectedTemplateId, setSelectedTemplateId] = useState(null)

  // Pre-select defaultTemplate on first load (when user hasn't made a choice yet)
  useEffect(() => {
    if (defaultTemplate && selectedTemplateId === null) {
      setSelectedTemplateId(defaultTemplate.id)
    }
  }, [defaultTemplate, selectedTemplateId])

  // Derive the active template: explicit selection → defaultTemplate → null (fallback)
  const selectedTemplate = useMemo(() => {
    if (selectedTemplateId) {
      return exportTemplates.find(t => t.id === selectedTemplateId) ?? defaultTemplate
    }
    return defaultTemplate
  }, [selectedTemplateId, exportTemplates, defaultTemplate])

  const [viewPrompt, setViewPrompt] = useState(null)
  const [copied, setCopied] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterPage, setFilterPage] = useState('')
  const [filterSpeech, setFilterSpeech] = useState('')
  const [inlineError, setInlineError] = useState('')

  if (loading) return <LoadingState label="Carregando prompts gerados…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />
  if (prompts.length === 0) return (
    <EmptyState
      icon={Sparkles}
      heading="Nenhum prompt gerado ainda"
      body='Gere prompts no Bulk Generator ou no Prompt Generator.'
    />
  )

  const filtered = prompts
    .filter(p => {
      if (filterStatus && p.status !== filterStatus) return false
      if (filterPage && p.page_id !== filterPage) return false
      if (filterSpeech && p.speech_id !== filterSpeech) return false
      return true
    })
    .sort((a, b) => new Date(b.created?.replace(' ', 'T') || b.created_at?.replace(' ', 'T') || 0) - new Date(a.created?.replace(' ', 'T') || a.created_at?.replace(' ', 'T') || 0))

  async function updateStatus(id, status) {
    const patch = { status, ...(status === 'posted' ? { used_at: new Date().toISOString() } : {}) }
    try {
      await updateItem('generated_prompts', id, patch)
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetch()
    }
  }

  async function handleDelete(id) {
    const ok = await confirm({ message: 'Deletar este prompt?', danger: true })
    if (!ok) return
    try {
      await deleteItem('generated_prompts', id)
      refetch()
    } catch (err) {
      setInlineError('Não foi possível deletar. Tente novamente.')
      refetch()
    }
  }

  async function handleCopy(prompt) {
    const text = selectedTemplate
      ? renderTemplate(prompt, selectedTemplate, {
          seq: 1,
          slot: (prompt.post_slot || '').split('#')[0],
          pageName: pages?.find(p => p.id === prompt.page_id)?.page_name || '',
          // WR-04: no caption opt — renderTemplate derives it from the record
          // (promptRecord.caption fallback); passing it here duplicated that logic.
        })
      : prompt.final_prompt
    try {
      await copyToClipboard(text)
      setCopied(prompt.id)
      setTimeout(() => setCopied(''), 2000)
    } catch {
      // WR-04: don't flash "copiado!" when the clipboard write actually failed
      setInlineError('Não foi possível copiar para a área de transferência.')
    }
  }

  function handleExportOne(prompt) {
    exportAsMarkdown(prompt.final_prompt, `prompt-${prompt.id}.md`)
  }

  // Phase 29: export all filtered prompts using the selected template (or legacy fallback)
  function exportFiltered() {
    if (filtered.length === 0) return
    if (selectedTemplate) {
      const combined = filtered.map((p, i) =>
        renderTemplate(p, selectedTemplate, {
          seq: i + 1,
          slot: (p.post_slot || '').split('#')[0],
          pageName: pages?.find(pg => pg.id === p.page_id)?.page_name || '',
          // WR-04: caption comes from the record via renderTemplate's fallback.
        })
      ).join('\n\n---\n\n')
      exportAsMarkdown(combined, `prompts-${new Date().toISOString().split('T')[0]}.md`)
    } else {
      exportAllAsMarkdown(filtered)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Generated Prompts</h1>
          <p className="text-gray-500 text-sm">{prompts.length} prompts no histórico</p>
        </div>
        {filtered.length > 0 && (
          <div className="flex items-center gap-3">
            {exportTemplates.length > 0 && (
              <select
                className="select-field w-44 text-xs"
                value={selectedTemplateId ?? defaultTemplate?.id ?? ''}
                onChange={e => setSelectedTemplateId(e.target.value || null)}
                title="Template de exportação"
              >
                {exportTemplates.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}{t.is_default ? ' (padrão)' : ''}
                  </option>
                ))}
              </select>
            )}
            <button onClick={exportFiltered} className="btn-secondary flex items-center gap-2">
              <Download className="w-4 h-4" /> Exportar Todos (.md)
            </button>
          </div>
        )}
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {/* Filters */}
      <div className="flex gap-3 mb-4">
        <select className="select-field w-44" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="">Todos status</option>
          <option value="generated">Gerado</option>
          <option value="video_ready">Vídeo Pronto</option>
          <option value="posted">Postado</option>
          <option value="rejected">Rejeitado</option>
        </select>
        <select className="select-field w-48" value={filterPage} onChange={e => setFilterPage(e.target.value)}>
          <option value="">Todas páginas</option>
          {(pages ?? []).map(p => <option key={p.id} value={p.id}>{p.page_name}</option>)}
        </select>
        <select className="select-field w-44" value={filterSpeech} onChange={e => setFilterSpeech(e.target.value)}>
          <option value="">Todas as falas</option>
          {(speeches ?? [])
            .slice()
            .sort((a, b) => (a.speech_code ?? '').localeCompare(b.speech_code ?? ''))
            .map(s => (
              <option key={s.id} value={s.id}>
                {s.speech_code} — {s.speech_text?.substring(0, 40)}…
              </option>
            ))}
        </select>
      </div>

      {/* List */}
      <div className="space-y-3">
        {filtered.map(prompt => {
          const pageName = pages?.find(p => p.id === prompt.page_id)?.page_name ?? prompt.page_id
          const personaName = personas?.find(p => p.id === prompt.persona_id)?.persona_name ?? prompt.persona_id
          const speechRecord = speeches?.find(s => s.id === prompt.speech_id)
          const ctaTypeBadgeClass = speechRecord?.cta_type === 'pergunta_ab' ? 'text-brand-primary bg-brand-primary/10'
            : speechRecord?.cta_type === 'opiniao_direta' ? 'text-gray-300 bg-dark-600'
            : speechRecord?.cta_type === 'experiencia' ? 'text-brand-green bg-brand-green/10'
            : speechRecord?.cta_type === 'desafio' ? 'text-brand-yellow bg-brand-yellow/10'
            : ''
          const reviewerBadge = getReviewerBadge(prompt)
          return (
            <div key={prompt.id} className="card">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <span className={`text-xs px-2 py-0.5 rounded ${STATUS_COLORS[prompt.status] ?? 'bg-dark-500 text-gray-300'}`}>{STATUS_LABELS[prompt.status] ?? prompt.status}</span>
                    {/* D-07: reviewer badge — ortogonal ao status de produção */}
                    {reviewerBadge ? (
                      <span
                        className={`text-xs px-2 py-0.5 rounded ${reviewerBadge.color}`}
                        title={reviewerBadge.reason || ''}
                      >
                        {reviewerBadge.label}
                      </span>
                    ) : !prompt.reviewer_reason ? (
                      <span className="text-xs text-gray-600 flex items-center gap-1" title="Aguardando revisão IA">
                        <Clock className="w-3 h-3" />
                        Não revisado
                      </span>
                    ) : null}
                    {pageName && <span className="text-xs text-gray-500">{pageName}</span>}
                    {personaName && <span className="text-xs text-gray-500">· {personaName}</span>}
                    {prompt.post_slot && <span className="text-xs text-brand-yellow">· Slot: {prompt.post_slot}</span>}
                  </div>
                  {speechRecord && (
                    <p className="text-xs text-gray-500 mt-0.5 font-mono">
                      <span className="text-brand-primary">{speechRecord.speech_code}</span>
                      {' · '}
                      {speechRecord.speech_text?.substring(0, 60)}…
                      {speechRecord.cta_type && (
                        <span className={`ml-1 px-1 py-0 rounded text-xs ${ctaTypeBadgeClass}`}>{speechRecord.cta_type}</span>
                      )}
                    </p>
                  )}
                  <p className="text-sm text-gray-400 line-clamp-2 font-mono">{prompt.final_prompt?.substring(0, 150)}...</p>
                  <p className="text-xs text-gray-600 mt-1">{formatDatePb(prompt.created || prompt.created_at)}</p>
                </div>
                <div className="flex items-center gap-1 ml-4">
                  <button onClick={() => setViewPrompt(prompt)} className="p-2 hover:bg-dark-600 rounded-lg text-gray-400 hover:text-white" title="Ver"><Eye className="w-4 h-4" /></button>
                  <button onClick={() => handleCopy(prompt)} className={`p-2 rounded-lg ${copied === prompt.id ? 'bg-brand-green/10 text-brand-green' : 'hover:bg-dark-600 text-gray-400 hover:text-white'}`} title="Copiar">
                    {copied === prompt.id ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <button onClick={() => handleExportOne(prompt)} className="p-2 hover:bg-dark-600 rounded-lg text-gray-400 hover:text-white" title="Download"><Download className="w-4 h-4" /></button>
                  {prompt.status !== 'posted' && (
                    <button onClick={() => updateStatus(prompt.id, 'posted')} className="p-2 hover:bg-brand-green/10 rounded-lg text-gray-400 hover:text-brand-green" title="Marcar postado"><CheckCircle className="w-4 h-4" /></button>
                  )}
                  <button onClick={() => handleDelete(prompt.id)} className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red" title="Deletar"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* View Modal */}
      {viewPrompt && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-3xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-bold">Prompt</h2>
                <span className={`text-xs px-2 py-0.5 rounded ${STATUS_COLORS[viewPrompt.status] ?? 'bg-dark-500 text-gray-300'}`}>{STATUS_LABELS[viewPrompt.status] ?? viewPrompt.status}</span>
                {/* D-07: reviewer detail in modal */}
                {(() => {
                  const b = getReviewerBadge(viewPrompt)
                  if (b) return <span className={`text-xs px-2 py-0.5 rounded ${b.color}`} title={b.reason || ''}>{b.label}</span>
                  return null
                })()}
              </div>
              <button onClick={() => setViewPrompt(null)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            {/* Reviewer detail block in modal */}
            {viewPrompt.reviewer_reason && (
              <div className="mb-3 px-3 py-2 rounded bg-brand-red/10 text-brand-red text-xs">
                <span className="font-semibold">Motivo da revisão:</span> {viewPrompt.reviewer_reason}
              </div>
            )}
            <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono bg-dark-900 rounded-lg p-4">
              {viewPrompt.final_prompt}
            </pre>
            {viewPrompt.caption && (
              <div className="mt-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-gray-400 font-semibold">Legenda</span>
                  <button
                    onClick={() => { copyToClipboard(viewPrompt.caption); setCopied('caption-' + viewPrompt.id); setTimeout(() => setCopied(''), 2000) }}
                    className={`p-1.5 rounded-lg text-xs flex items-center gap-1 ${copied === 'caption-' + viewPrompt.id ? 'bg-brand-green/10 text-brand-green' : 'hover:bg-dark-600 text-gray-400 hover:text-white'}`}
                    title="Copiar Legenda"
                  >
                    {copied === 'caption-' + viewPrompt.id ? <CheckCircle className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Copiar Legenda
                  </button>
                </div>
                <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono bg-dark-900 rounded-lg p-3">
                  {viewPrompt.caption}
                </pre>
              </div>
            )}
            <div className="flex gap-3 mt-4">
              <button onClick={() => { handleCopy(viewPrompt); }} className="btn-primary flex items-center gap-2">
                <Copy className="w-4 h-4" /> Copiar
              </button>
              <button onClick={() => handleExportOne(viewPrompt)} className="btn-secondary flex items-center gap-2">
                <Download className="w-4 h-4" /> Export .md
              </button>
              <select className="select-field w-40" value={viewPrompt.status} onChange={e => { updateStatus(viewPrompt.id, e.target.value); setViewPrompt({...viewPrompt, status: e.target.value}) }}>
                <option value="generated">Gerado</option>
                <option value="video_ready">Vídeo Pronto</option>
                <option value="posted">Postado</option>
                <option value="rejected">Rejeitado</option>
              </select>
            </div>
          </div>
        </div>
      )}
      {modal}
    </div>
  )
}
