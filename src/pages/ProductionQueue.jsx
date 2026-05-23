import { useState, useMemo, useCallback } from 'react'
import { getCollection, updateItem } from '../lib/storage'
import { copyToClipboard, exportAsMarkdown } from '../lib/exportUtils'
import {
  Play, CheckCircle, Copy, Download, Eye, X, ChevronLeft, ChevronRight,
  ArrowRight, Filter, CalendarDays, Clipboard, Send, Video, Clock, FileText
} from 'lucide-react'

const STATUS_FLOW = [
  { key: 'generated', label: 'Gerado', icon: Clipboard, color: 'text-gray-400', bg: 'bg-gray-500/10' },
  { key: 'video_ready', label: 'Vídeo Pronto', icon: Video, color: 'text-brand-yellow', bg: 'bg-brand-yellow/10' },
  { key: 'posted', label: 'Postado', icon: Send, color: 'text-brand-green', bg: 'bg-brand-green/10' },
]

export default function ProductionQueue() {
  const [prompts, setPrompts] = useState(() => getCollection('generated_prompts'))
  const [copiedIds, setCopiedIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('pq_copied_prompts') || '[]')) } catch { return new Set() }
  })
  const [copiedCaptionIds, setCopiedCaptionIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('pq_copied_captions') || '[]')) } catch { return new Set() }
  })
  const [viewPrompt, setViewPrompt] = useState(null)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterDate, setFilterDate] = useState('')
  const [filterPage, setFilterPage] = useState('')

  const personas = useMemo(() => getCollection('personas'), [])
  const pages = useMemo(() => getCollection('pages'), [])
  const scenarios = useMemo(() => getCollection('scenarios'), [])

  // Get unique dates
  const uniqueDates = useMemo(() =>
    [...new Set(prompts.map(p => p.production_date))].sort()
  , [prompts])

  // Unique pages used in prompts
  const usedPages = useMemo(() => {
    const ids = [...new Set(prompts.map(p => p.page_id).filter(Boolean))]
    return ids.map(id => ({ id, name: pages.find(p => p.id === id)?.page_name || id })).sort((a, b) => a.name.localeCompare(b.name))
  }, [prompts, pages])

  // Filtered prompts
  const filtered = useMemo(() => {
    let result = prompts
    if (filterStatus) result = result.filter(p => p.status === filterStatus)
    if (filterDate) result = result.filter(p => p.production_date === filterDate)
    if (filterPage) result = result.filter(p => p.page_id === filterPage)
    return result.sort((a, b) => a.production_date.localeCompare(b.production_date))
  }, [prompts, filterStatus, filterDate, filterPage])

  // Group by date
  const groupedByDate = useMemo(() => {
    const groups = {}
    for (const p of filtered) {
      const d = p.production_date
      if (!groups[d]) groups[d] = []
      groups[d].push(p)
    }
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b))
  }, [filtered])

  // Stats
  const stats = useMemo(() => ({
    total: prompts.length,
    generated: prompts.filter(p => p.status === 'generated').length,
    video_ready: prompts.filter(p => p.status === 'video_ready').length,
    posted: prompts.filter(p => p.status === 'posted').length,
  }), [prompts])

  // Find next prompt to process (first non-posted, prefer generated over video_ready)
  const nextPrompt = useMemo(() =>
    prompts.find(p => p.status === 'generated') ||
    prompts.find(p => p.status === 'video_ready')
  , [prompts])

  function advanceStatus(id) {
    const prompt = prompts.find(p => p.id === id)
    if (!prompt) return
    const nextStatus = prompt.status === 'generated' ? 'video_ready'
      : prompt.status === 'video_ready' ? 'posted' : 'posted'
    updateItem('generated_prompts', id, { status: nextStatus, used_at: nextStatus === 'posted' ? new Date().toISOString() : prompt.used_at })
    setPrompts(getCollection('generated_prompts'))
  }

  function copyAndAdvance(prompt) {
    copyToClipboard(prompt.final_prompt)
    setCopiedIds(prev => {
      const next = new Set([...prev, prompt.id])
      localStorage.setItem('pq_copied_prompts', JSON.stringify([...next]))
      return next
    })
    // Auto-advance from generated to video_ready
    if (prompt.status === 'generated') {
      advanceStatus(prompt.id)
    }
  }

  function copyNext() {
    if (!nextPrompt) return
    copyAndAdvance(nextPrompt)
  }

  function extractCaption(prompt) {
    if (!prompt) return null
    const mainMarker = '**📱 LEGENDA PARA O REELS:**'
    const legacyMarker = '**legenda_instagram:**'

    let idx = prompt.indexOf(mainMarker)
    if (idx !== -1) {
      let caption = prompt.substring(idx + mainMarker.length).trim()
      const sepIdx = caption.indexOf('\n---\n')
      if (sepIdx !== -1) caption = caption.substring(0, sepIdx).trim()
      return caption
    }

    idx = prompt.indexOf(legacyMarker)
    if (idx !== -1) {
      return prompt.substring(idx + legacyMarker.length).trim()
    }

    return null
  }

  function copyCaption(p) {
    const caption = extractCaption(p.final_prompt)
    if (!caption) return
    copyToClipboard(caption)
    setCopiedCaptionIds(prev => {
      const next = new Set([...prev, p.id])
      localStorage.setItem('pq_copied_captions', JSON.stringify([...next]))
      return next
    })
  }

  function exportDay(date, dayPrompts) {
    const combined = dayPrompts.map(p => p.final_prompt).join('\n\n---\n\n')
    exportAsMarkdown(combined, `prompts-${date}.md`)
  }

  function markDayPosted(date) {
    const dayPrompts = prompts.filter(p => p.production_date === date)
    for (const p of dayPrompts) {
      if (p.status !== 'posted') {
        updateItem('generated_prompts', p.id, { status: 'posted', used_at: new Date().toISOString() })
      }
    }
    setPrompts(getCollection('generated_prompts'))
  }

  function getPageName(pageId) {
    return pages.find(p => p.id === pageId)?.page_name || '(Sem página)'
  }

  function getPersonaName(personaId) {
    return personas.find(p => p.id === personaId)?.persona_name || '—'
  }

  function getScenarioName(scenarioId) {
    if (!scenarioId) return null
    return scenarios.find(s => s.id === scenarioId)?.scenario_name || null
  }

  function formatDateLabel(dateStr) {
    return new Date(dateStr + 'T12:00:00').toLocaleDateString('pt-BR', {
      weekday: 'short', day: '2-digit', month: 'short'
    })
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Production Queue</h1>
          <p className="text-gray-500 text-sm">Gerencie o fluxo: Prompt → Veo3 → Postado</p>
        </div>
        {nextPrompt && (
          <button
            onClick={copyNext}
            className="btn-primary flex items-center gap-2 px-6 py-3 text-base animate-pulse hover:animate-none"
          >
            <Copy className="w-5 h-5" />
            Copiar Próximo Prompt
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="card text-center">
          <p className="text-3xl font-bold text-white">{stats.total}</p>
          <p className="text-xs text-gray-500">Total</p>
        </div>
        <button onClick={() => setFilterStatus(filterStatus === 'generated' ? '' : 'generated')} className={`card text-center transition ${filterStatus === 'generated' ? 'ring-2 ring-gray-400' : ''}`}>
          <p className="text-3xl font-bold text-gray-400">{stats.generated}</p>
          <p className="text-xs text-gray-500">Aguardando Veo3</p>
        </button>
        <button onClick={() => setFilterStatus(filterStatus === 'video_ready' ? '' : 'video_ready')} className={`card text-center transition ${filterStatus === 'video_ready' ? 'ring-2 ring-brand-yellow' : ''}`}>
          <p className="text-3xl font-bold text-brand-yellow">{stats.video_ready}</p>
          <p className="text-xs text-gray-500">Vídeo Pronto</p>
        </button>
        <button onClick={() => setFilterStatus(filterStatus === 'posted' ? '' : 'posted')} className={`card text-center transition ${filterStatus === 'posted' ? 'ring-2 ring-brand-green' : ''}`}>
          <p className="text-3xl font-bold text-brand-green">{stats.posted}</p>
          <p className="text-xs text-gray-500">Postado</p>
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4">
        <Filter className="w-4 h-4 text-gray-400" />
        <select
          className="select-field w-48 text-xs"
          value={filterPage}
          onChange={e => setFilterPage(e.target.value)}
        >
          <option value="">Todas as páginas</option>
          {usedPages.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select
          className="select-field w-48 text-xs"
          value={filterDate}
          onChange={e => setFilterDate(e.target.value)}
        >
          <option value="">Todas as datas</option>
          {uniqueDates.map(d => (
            <option key={d} value={d}>{formatDateLabel(d)}</option>
          ))}
        </select>
        {(filterStatus || filterDate || filterPage) && (
          <button onClick={() => { setFilterStatus(''); setFilterDate(''); setFilterPage('') }} className="text-xs text-gray-500 hover:text-white">
            Limpar filtros
          </button>
        )}
        <span className="text-xs text-gray-500 ml-auto">{filtered.length} prompts</span>
      </div>

      {/* Queue by Date */}
      {prompts.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-gray-500">Nenhum prompt salvo. Gere prompts no <span className="text-brand-primary">Bulk Generator</span> e salve.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByDate.map(([date, dayPrompts]) => {
            const dayStats = {
              generated: dayPrompts.filter(p => p.status === 'generated').length,
              video_ready: dayPrompts.filter(p => p.status === 'video_ready').length,
              posted: dayPrompts.filter(p => p.status === 'posted').length,
            }
            const allPosted = dayStats.posted === dayPrompts.length

            return (
              <div key={date}>
                <div className="flex items-center gap-3 mb-3">
                  <h2 className="text-lg font-bold">
                    {new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
                  </h2>
                  <span className="text-xs px-2 py-0.5 bg-dark-600 rounded">{dayPrompts.length} prompts</span>
                  {dayStats.generated > 0 && <span className="text-xs px-2 py-0.5 bg-gray-500/10 text-gray-400 rounded">{dayStats.generated} aguardando</span>}
                  {dayStats.video_ready > 0 && <span className="text-xs px-2 py-0.5 bg-brand-yellow/10 text-brand-yellow rounded">{dayStats.video_ready} prontos</span>}
                  {dayStats.posted > 0 && <span className="text-xs px-2 py-0.5 bg-brand-green/10 text-brand-green rounded">{dayStats.posted} postados</span>}
                  <div className="ml-auto flex gap-2">
                    <button onClick={() => exportDay(date, dayPrompts)} className="text-xs text-gray-400 hover:text-white flex items-center gap-1">
                      <Download className="w-3 h-3" /> Export dia
                    </button>
                    {!allPosted && (
                      <button onClick={() => markDayPosted(date)} className="text-xs text-brand-green hover:underline flex items-center gap-1">
                        <CheckCircle className="w-3 h-3" /> Marcar tudo postado
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full h-1.5 bg-dark-600 rounded-full mb-3 overflow-hidden">
                  <div className="h-full flex">
                    <div className="bg-brand-green transition-all" style={{ width: `${(dayStats.posted / dayPrompts.length) * 100}%` }} />
                    <div className="bg-brand-yellow transition-all" style={{ width: `${(dayStats.video_ready / dayPrompts.length) * 100}%` }} />
                  </div>
                </div>

                <div className="space-y-2">
                  {dayPrompts.map(p => {
                    const statusInfo = STATUS_FLOW.find(s => s.key === p.status) || STATUS_FLOW[0]
                    const StatusIcon = statusInfo.icon
                    const isCopied = copiedIds.has(p.id)
                    const isNext = nextPrompt?.id === p.id

                    return (
                      <div key={p.id} className={`flex items-center gap-3 p-3 rounded-lg transition ${isNext ? 'bg-brand-primary/5 border border-brand-primary/30' : 'bg-dark-800 border border-dark-700'}`}>
                        {/* Status */}
                        <button
                          onClick={() => advanceStatus(p.id)}
                          className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium ${statusInfo.bg} ${statusInfo.color} hover:brightness-125 transition min-w-[110px]`}
                          title="Clique para avançar status"
                        >
                          <StatusIcon className="w-3.5 h-3.5" />
                          {statusInfo.label}
                          {p.status !== 'posted' && <ArrowRight className="w-3 h-3 ml-auto opacity-50" />}
                        </button>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-xs text-gray-500">{getPageName(p.page_id)}</span>
                            <span className="text-xs text-gray-600">·</span>
                            <span className="text-xs text-gray-500">{getPersonaName(p.persona_id)}</span>
                            {getScenarioName(p.scenario_id) && (
                              <>
                                <span className="text-xs text-gray-600">·</span>
                                <span className="text-xs text-brand-primary/70">{getScenarioName(p.scenario_id)}</span>
                              </>
                            )}
                          </div>
                          <p className="text-sm text-gray-300 truncate">
                            {p.final_prompt?.split('"')[1]?.substring(0, 80) || '...'}
                          </p>
                        </div>

                        {/* Next indicator */}
                        {isNext && <span className="text-xs px-2 py-0.5 bg-brand-primary/20 text-brand-primary rounded font-medium">PRÓXIMO</span>}

                        {/* Actions */}
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => copyAndAdvance(p)}
                            className={`p-1.5 rounded transition ${isCopied ? 'bg-brand-green/20 text-brand-green' : 'hover:bg-dark-600 text-gray-500 hover:text-white'}`}
                            title="Copiar prompt"
                          >
                            {isCopied ? <CheckCircle className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          {extractCaption(p.final_prompt) && (
                            <button
                              onClick={() => copyCaption(p)}
                              className={`p-1.5 rounded transition ${copiedCaptionIds.has(p.id) ? 'bg-brand-yellow/20 text-brand-yellow' : 'hover:bg-dark-600 text-gray-500 hover:text-white'}`}
                              title="Copiar legenda"
                            >
                              {copiedCaptionIds.has(p.id) ? <CheckCircle className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                            </button>
                          )}
                          <button onClick={() => setViewPrompt(p)} className="p-1.5 hover:bg-dark-600 rounded text-gray-500 hover:text-white" title="Ver prompt">
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* View Modal */}
      {viewPrompt && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-3xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-bold">{getPageName(viewPrompt.page_id)}</h2>
                <span className="text-sm text-gray-500">{viewPrompt.production_date}</span>
              </div>
              <button onClick={() => setViewPrompt(null)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono bg-dark-900 rounded-lg p-4">
              {viewPrompt.final_prompt}
            </pre>
            <div className="flex gap-3 mt-4">
              <button onClick={() => copyAndAdvance(viewPrompt)} className="btn-primary flex items-center gap-2">
                <Copy className="w-4 h-4" /> Copiar Prompt
              </button>
              {extractCaption(viewPrompt.final_prompt) && (
                <button onClick={() => copyCaption(viewPrompt)} className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition ${copiedCaptionIds.has(viewPrompt.id) ? 'bg-brand-yellow/20 text-brand-yellow' : 'bg-dark-600 text-gray-300 hover:text-white'}`}>
                  {copiedCaptionIds.has(viewPrompt.id) ? <CheckCircle className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                  {copiedCaptionIds.has(viewPrompt.id) ? 'Copiada!' : 'Copiar Legenda'}
                </button>
              )}
              <button onClick={() => advanceStatus(viewPrompt.id)} className="btn-secondary flex items-center gap-2">
                <ArrowRight className="w-4 h-4" /> Avançar Status
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
