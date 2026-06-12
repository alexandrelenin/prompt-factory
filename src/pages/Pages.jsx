import { useState } from 'react'
import pb from '../lib/pb'
import { addItem, updateItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { mapPbError } from '../lib/pbError'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { Plus, Edit2, Trash2, X, FileText, Loader2 } from 'lucide-react'

const emptyForm = { page_name: '', niche: '', target_audience: '', language: 'Spanish', persona_id: '', daily_video_goal: 5, status: 'active' }

export default function Pages() {
  const { data: pages, loading, error, refetch } = useCollection('pages')
  const { data: personas } = useCollection('personas')
  const { confirm, modal } = useConfirm()

  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [inlineError, setInlineError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)

  if (loading) return <LoadingState label="Carregando páginas…" />
  if (error)   return <ErrorState message={error.message} onRetry={refetch} />

  async function save() {
    if (!form.page_name) return
    if (saving) return
    setSaving(true)
    try {
      const payload = {
        page_name: form.page_name,
        niche: form.niche,
        target_audience: form.target_audience,
        language: form.language,
        persona_id: form.persona_id,
        daily_video_goal: form.daily_video_goal,
        status: form.status,
      }
      if (editing) await updateItem('pages', editing.id, payload)
      else         await addItem('pages', payload)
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

  function handleEdit(page) {
    setForm({
      page_name: page.page_name ?? '',
      niche: page.niche ?? '',
      target_audience: page.target_audience ?? '',
      language: page.language ?? 'Spanish',
      persona_id: page.persona_id ?? '',
      daily_video_goal: page.daily_video_goal ?? 5,
      status: page.status ?? 'active',
    })
    setEditing(page)
    setInlineError('')
    setShowModal(true)
  }

  async function confirmDeletePage(page) {
    if (deleting) return
    let linked = []
    try {
      linked = await pb.collection('generated_prompts').getFullList({
        filter: pb.filter('page_id = {:id}', { id: page.id }),
        requestKey: null,
      })
    } catch {
      // se falhar a consulta, segue sem contagem
    }
    const total = linked.length
    const naFila = linked.filter(p => p.status === 'generated').length
    const details = total > 0
      ? `${total} prompt(s), ${naFila} na fila — os prompts NÃO serão apagados.`
      : null
    const ok = await confirm({
      message: `Deletar a página "${page.page_name}"?`,
      details,
      danger: true,
    })
    if (!ok) return
    setDeleting(page.id)
    try {
      await deleteItem('pages', page.id)
      refetch()
    } catch (err) {
      setInlineError(mapPbError(err).message)
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div>
      {modal}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Pages</h1>
          <p className="text-gray-500 text-sm">{pages.length} páginas cadastradas</p>
        </div>
        <button onClick={() => { setForm(emptyForm); setEditing(null); setInlineError(''); setShowModal(true) }} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> Nova Página
        </button>
      </div>

      {inlineError && (
        <p className="text-sm text-brand-red mb-3">{inlineError}</p>
      )}

      {pages.length === 0 ? (
        <EmptyState
          icon={FileText}
          heading="Nenhuma página ainda"
          body='Crie uma página pelo botão "Nova Página" acima.'
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {pages.map(page => {
            const persona = personas?.find(p => p.id === page.persona_id)
            return (
              <div key={page.id} className="card">
                <div className="flex items-start justify-between mb-3">
                  <h3 className="font-semibold">{page.page_name}</h3>
                  <span className={`text-xs px-2 py-0.5 rounded ${page.status === 'active' ? 'bg-brand-green/10 text-brand-green' : 'bg-dark-500 text-gray-400'}`}>
                    {page.status}
                  </span>
                </div>
                <div className="space-y-1 text-sm text-gray-400">
                  <p><span className="text-gray-500">Nicho:</span> {page.niche || '—'}</p>
                  <p><span className="text-gray-500">Audiência:</span> {page.target_audience || '—'}</p>
                  <p><span className="text-gray-500">Idioma:</span> {page.language}</p>
                  <p><span className="text-gray-500">Persona:</span> {persona?.persona_name || '—'}</p>
                  <p><span className="text-gray-500">Meta diária:</span> {page.daily_video_goal} vídeos</p>
                </div>
                <div className="flex gap-2 mt-4 pt-3 border-t border-dark-600">
                  <button onClick={() => handleEdit(page)} className="p-2 hover:bg-dark-600 rounded-lg text-gray-400 hover:text-white"><Edit2 className="w-4 h-4" /></button>
                  <button
                    onClick={() => confirmDeletePage(page)}
                    disabled={deleting === page.id}
                    className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red disabled:opacity-50"
                  >
                    {deleting === page.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal criar/editar */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{editing ? 'Editar' : 'Nova'} Página</h2>
              <button onClick={() => { setShowModal(false); setInlineError('') }}><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="label">Nome da Página</label>
                <input className="input-field" value={form.page_name} onChange={e => setForm({...form, page_name: e.target.value})} />
              </div>
              <div>
                <label className="label">Nicho</label>
                <input className="input-field" value={form.niche} onChange={e => setForm({...form, niche: e.target.value})} />
              </div>
              <div>
                <label className="label">Audiência Alvo</label>
                <input className="input-field" value={form.target_audience} onChange={e => setForm({...form, target_audience: e.target.value})} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Idioma</label>
                  <select className="select-field" value={form.language} onChange={e => setForm({...form, language: e.target.value})}>
                    <option value="Spanish">Spanish</option>
                    <option value="Portuguese">Portuguese</option>
                    <option value="English">English</option>
                  </select>
                </div>
                <div>
                  <label className="label">Meta Diária</label>
                  <input type="number" className="input-field" value={form.daily_video_goal} onChange={e => setForm({...form, daily_video_goal: parseInt(e.target.value) || 5})} />
                </div>
              </div>
              <div>
                <label className="label">Persona</label>
                <select className="select-field" value={form.persona_id} onChange={e => setForm({...form, persona_id: e.target.value})}>
                  <option value="">Selecionar...</option>
                  {(personas ?? []).map(p => <option key={p.id} value={p.id}>{p.persona_name} ({p.persona_id})</option>)}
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
