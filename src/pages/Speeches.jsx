import { useState } from 'react'
import pb from '../lib/pb'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, Trash2, X, MessageSquare, Sparkles, Loader2, Users } from 'lucide-react'
import ImportCompetitorModal from '../components/ImportCompetitorModal'

const CATEGORIES = ['conexão emocional', 'curiosidade', 'romance', 'sedução leve', 'vulnerabilidade', 'nostalgia', 'pergunta direta', 'pega']
const GOALS = ['comentário', 'like', 'share', 'save', 'dm']

const emptyForm = {
  speech_code: '', speech_text: '', language: 'Spanish',
  emotion_category: 'conexão emocional', intensity_level: 2,
  engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active'
}

export default function Speeches() {
  const { data: speeches, loading, error, refetch } = useCollection('speeches')
  const { data: personas } = useCollection('personas')

  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [filterCategory, setFilterCategory] = useState('')
  const [filterIntensity, setFilterIntensity] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [aiGenerating, setAiGenerating] = useState(false)
  const [aiQty, setAiQty] = useState(10)
  const [aiCategory, setAiCategory] = useState('')
  const [showAiModal, setShowAiModal] = useState(false)
  const [aiResult, setAiResult] = useState(null)
  const [inlineError, setInlineError] = useState('')
  const [showImportModal, setShowImportModal] = useState(false)
  const [pegaMode, setPegaMode] = useState(false)
  // PF-1: nasce LIGADO. Desde 08/10/2026 o servidor trata isto como MODO PREGUNTA
  // (fala termina em pergunta pura, sem pedir comentário); o nome ficou por compat.
  const [commentFocus, setCommentFocus] = useState(true)
  const perPage = 15

  const API_URL = window.location.hostname === 'localhost'
    ? 'http://localhost:3050'
    : window.location.origin

  const availableCount = (speeches ?? []).filter(s => s.use_count === 0 && s.status === 'active').length
  const poolColor = availableCount > 200 ? 'text-brand-green' : availableCount >= 50 ? 'text-brand-yellow' : 'text-brand-red'

  if (loading) return <LoadingState label="Carregando falas…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />
  if (speeches.length === 0) return (
    <EmptyState
      icon={MessageSquare}
      heading="Nenhuma fala ainda"
      body='Crie uma fala pelo botão "Nova Fala" acima ou use o gerador IA.'
    />
  )

  async function generateAiSpeeches() {
    setAiGenerating(true)
    setAiResult(null)
    try {
      const existingTexts = speeches.map(s => s.speech_text)

      const response = await fetch(`${API_URL}/api/generate-speeches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + pb.authStore.token },
        body: JSON.stringify({
          quantity: aiQty,
          category: aiCategory || undefined,
          existingSpeeches: existingTexts.slice(-100),
          pegaMode,
          commentFocus,
        })
      })
      if (!response.ok) throw new Error('API error')
      const data = await response.json()

      // Build new speech objects — PB assigns IDs server-side (no client-side ID generation)
      // WR-05: use timestamp base to avoid collision on concurrent saves or after deletes
      const nextCode = `AI${Date.now()}`
      const aiSpeeches = data.speeches.map((s, i) => ({
        speech_code: `${nextCode}-${i}`,
        speech_text: s.speech_text,
        language: 'Spanish',
        emotion_category: s.emotion_category,
        intensity_level: s.intensity_level,
        engagement_goal: s.engagement_goal,
        target_audience: 'Mujeres 40+',
        status: 'active',
        cta_type: s.cta_type || '',
      }))

      try {
        const CHUNK = 10
        let savedCount = 0
        for (let i = 0; i < aiSpeeches.length; i += CHUNK) {
          const batch = aiSpeeches.slice(i, i + CHUNK)
          const results = await Promise.allSettled(batch.map(s => addItem('speeches', s)))
          savedCount += results.filter(r => r.status === 'fulfilled').length
        }
        refetch()
        setAiResult({ count: savedCount, cost: data.usage?.estimated_cost })
      } catch (err) {
        setInlineError(mapPbError(err).message)
        refetch()  // reconcile partial successes
        setAiResult({ error: err.message })
      }
    } catch (err) {
      setAiResult({ error: err.message })
    }
    setAiGenerating(false)
  }

  const filtered = speeches.filter(s => {
    if (filterCategory && s.emotion_category !== filterCategory) return false
    if (filterIntensity && s.intensity_level !== parseInt(filterIntensity)) return false
    return true
  })

  const totalPages = Math.ceil(filtered.length / perPage)
  const paginated = filtered.slice((currentPage - 1) * perPage, currentPage * perPage)

  async function save() {
    if (!form.speech_code || !form.speech_text) return
    const payload = { ...form, intensity_level: parseInt(form.intensity_level) }
    try {
      if (editing) await updateItem('speeches', editing.id, payload)
      else         await addItem('speeches', payload)
      refetch()
      setShowModal(false)
      setEditing(null)
      setForm(emptyForm)
    } catch (err) {
      setInlineError(mapPbError(err).message)
    }
  }

  function handleEdit(speech) {
    setForm(speech)
    setEditing(speech)
    setShowModal(true)
  }

  async function handleDelete(id) {
    if (!confirm('Deletar esta fala?')) return
    try {
      await deleteItem('speeches', id)
      refetch()
    } catch (err) {
      setInlineError('Não foi possível deletar. Tente novamente.')
      refetch()
    }
  }

  const intensityColor = (level) => {
    if (level <= 1) return 'text-brand-green'
    if (level <= 2) return 'text-brand-primary'
    if (level <= 3) return 'text-brand-yellow'
    return 'text-brand-orange'
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Speeches</h1>
          <p className="text-gray-500 text-sm">{speeches.length} falas cadastradas</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowImportModal(true)} className="btn-secondary flex items-center gap-2">
            <Users className="w-4 h-4" /> Importar Concorrente
          </button>
          <button onClick={() => setShowAiModal(true)} className="btn-secondary flex items-center gap-2 border-brand-yellow/50 text-brand-yellow hover:bg-brand-yellow/10">
            <Sparkles className="w-4 h-4" /> Gerar com IA
          </button>
          <button onClick={() => { setForm(emptyForm); setEditing(null); setShowModal(true) }} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" /> Nova Fala
          </button>
        </div>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {/* Pool Banner */}
      <div className="flex items-center gap-3 mb-4 p-3 bg-dark-800 rounded-lg border border-dark-600">
        <span className={`text-2xl font-semibold ${poolColor}`}>{availableCount}</span>
        <div>
          <p className="text-sm text-gray-300">falas disponíveis</p>
          <p className="text-xs text-gray-500">nunca usadas · pool global</p>
        </div>
        <button
          onClick={() => setShowAiModal(true)}
          className="ml-auto btn-secondary text-xs flex items-center gap-1 border-brand-yellow/50 text-brand-yellow hover:bg-brand-yellow/10"
        >
          <Sparkles className="w-3 h-3" /> Gerar mais com IA
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-4">
        <select className="select-field w-48" value={filterCategory} onChange={e => { setFilterCategory(e.target.value); setCurrentPage(1) }}>
          <option value="">Todas categorias</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="select-field w-40" value={filterIntensity} onChange={e => { setFilterIntensity(e.target.value); setCurrentPage(1) }}>
          <option value="">Todas intensidades</option>
          <option value="1">1 - Leve</option>
          <option value="2">2 - Médio</option>
          <option value="3">3 - Forte</option>
          <option value="4">4 - Intenso</option>
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-dark-600">
              <th className="text-left py-3 px-3 text-gray-500 font-medium">Código</th>
              <th className="text-left py-3 px-3 text-gray-500 font-medium">Fala</th>
              <th className="text-left py-3 px-3 text-gray-500 font-medium">Categoria</th>
              <th className="text-center py-3 px-3 text-gray-500 font-medium">Int.</th>
              <th className="text-left py-3 px-3 text-gray-500 font-medium">Goal</th>
              <th className="text-right py-3 px-3 text-gray-500 font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map(speech => (
              <tr key={speech.id} className="border-b border-dark-700 hover:bg-dark-700/50">
                <td className="py-3 px-3 font-mono text-brand-accent text-xs">{speech.speech_code}</td>
                <td className="py-3 px-3 max-w-xs">
                  <p className="line-clamp-1">"{speech.speech_text}"</p>
                  <span className="text-xs text-gray-500">{speech.language}</span>
                </td>
                <td className="py-3 px-3">
                  <span className="text-xs px-2 py-0.5 bg-dark-600 rounded">{speech.emotion_category}</span>
                </td>
                <td className={`py-3 px-3 text-center font-bold ${intensityColor(speech.intensity_level)}`}>
                  {speech.intensity_level}
                </td>
                <td className="py-3 px-3 text-gray-400">{speech.engagement_goal}</td>
                <td className="py-3 px-3 text-right">
                  <div className="flex justify-end gap-1">
                    <button onClick={() => handleEdit(speech)} className="p-1.5 hover:bg-dark-600 rounded text-gray-400 hover:text-white"><Edit2 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => handleDelete(speech.id)} className="p-1.5 hover:bg-brand-red/10 rounded text-gray-400 hover:text-brand-red"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
              <h2 className="text-lg font-bold">{editing ? 'Editar' : 'Nova'} Fala</h2>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Código</label>
                  <input className="input-field" placeholder="F001" value={form.speech_code} onChange={e => setForm({...form, speech_code: e.target.value})} />
                </div>
                <div>
                  <label className="label">Idioma</label>
                  <select className="select-field" value={form.language} onChange={e => setForm({...form, language: e.target.value})}>
                    <option value="Spanish">Spanish</option>
                    <option value="Portuguese">Portuguese</option>
                    <option value="English">English</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Texto da Fala</label>
                <textarea className="input-field h-24" value={form.speech_text} onChange={e => setForm({...form, speech_text: e.target.value})} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Categoria Emocional</label>
                  <select className="select-field" value={form.emotion_category} onChange={e => setForm({...form, emotion_category: e.target.value})}>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Intensidade (1-4)</label>
                  <select className="select-field" value={form.intensity_level} onChange={e => setForm({...form, intensity_level: e.target.value})}>
                    <option value="1">1 - Leve</option>
                    <option value="2">2 - Médio</option>
                    <option value="3">3 - Forte</option>
                    <option value="4">4 - Intenso</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Engagement Goal</label>
                  <select className="select-field" value={form.engagement_goal} onChange={e => setForm({...form, engagement_goal: e.target.value})}>
                    {GOALS.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Audiência Alvo</label>
                  <input className="input-field" value={form.target_audience} onChange={e => setForm({...form, target_audience: e.target.value})} />
                </div>
              </div>
              <div>
                <label className="label">Status</label>
                <select className="select-field" value={form.status} onChange={e => setForm({...form, status: e.target.value})}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowModal(false)} className="btn-secondary flex-1">Cancelar</button>
              <button onClick={save} className="btn-primary flex-1">Salvar</button>
            </div>
          </div>
        </div>
      )}

      {/* AI Generation Modal */}
      {showAiModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-brand-yellow" />
                <h2 className="text-lg font-bold">Gerar Falas com IA</h2>
              </div>
              <button onClick={() => { setShowAiModal(false); setAiResult(null) }}><X className="w-5 h-5 text-gray-400" /></button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="label">Quantidade</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  className="input-field w-full"
                  value={aiQty}
                  onChange={e => setAiQty(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="label">Categoria (opcional)</label>
                <select className="select-field w-full" value={aiCategory} onChange={e => setAiCategory(e.target.value)}>
                  <option value="">Todas (variadas)</option>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div className="flex items-center justify-between p-3 bg-dark-900 rounded-lg">
                <div>
                  <p className="text-sm font-medium">Modo Pega</p>
                  <p className="text-xs text-gray-400">Frases de abordagem elegante terminando em "?"</p>
                </div>
                <button
                  onClick={() => setPegaMode(v => !v)}
                  className={`w-11 h-6 rounded-full transition-colors ${pegaMode ? 'bg-brand-primary' : 'bg-dark-600'}`}
                >
                  <span className={`block w-5 h-5 bg-white rounded-full transition-transform mx-0.5 ${pegaMode ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
              {pegaMode && <p className="text-xs text-brand-primary">emotion_category será "pega", frases terminam em "?"</p>}

              <div className="flex items-center justify-between p-3 bg-dark-900 rounded-lg">
                <div>
                  <p className="text-sm font-medium">Foco em pergunta</p>
                  <p className="text-xs text-gray-400">Termina em pergunta pura (1-3 palavras), sem pedir comentário</p>
                </div>
                <button
                  onClick={() => setCommentFocus(v => !v)}
                  className={`w-11 h-6 rounded-full transition-colors ${commentFocus ? 'bg-brand-primary' : 'bg-dark-600'}`}
                >
                  <span className={`block w-5 h-5 bg-white rounded-full transition-transform mx-0.5 ${commentFocus ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
              {commentFocus && pegaMode && (
                <p className="text-xs text-gray-500">Modo Pega ativo — o foco em pergunta fica em espera (os dois brigam por formato).</p>
              )}

              <div className="bg-dark-900 rounded-lg p-3 text-xs text-gray-400">
                <p>A IA vai gerar {aiQty} falas únicas que nunca foram usadas.</p>
                <p className="mt-1">Custo estimado: ~${(aiQty * 0.0001).toFixed(4)} USD</p>
                <p className="mt-1 text-gray-500">Total atual: {speeches.length} falas no banco</p>
              </div>

              {aiResult && !aiResult.error && (
                <div className="bg-brand-green/10 border border-brand-green/30 rounded-lg p-3 text-sm text-brand-green">
                  ✅ {aiResult.count} falas geradas e salvas! (custo: ${aiResult.cost})
                </div>
              )}

              {aiResult?.error && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-sm text-red-400">
                  ❌ Erro: {aiResult.error}
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-5">
              <button onClick={() => { setShowAiModal(false); setAiResult(null) }} className="btn-secondary flex-1">Fechar</button>
              <button
                onClick={generateAiSpeeches}
                disabled={aiGenerating}
                className="btn-primary flex-1 flex items-center justify-center gap-2"
              >
                {aiGenerating ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Gerando...</>
                ) : (
                  <><Sparkles className="w-4 h-4" /> Gerar {aiQty} Falas</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {showImportModal && (
        <ImportCompetitorModal onClose={() => setShowImportModal(false)} />
      )}
    </div>
  )
}
