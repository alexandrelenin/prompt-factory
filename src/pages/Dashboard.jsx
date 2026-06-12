import { useMemo } from 'react'
import { useCollection } from '../lib/useCollection'
import pb from '../lib/pb'
import { pbDateOnly } from '../lib/dates'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import { FileText, CheckCircle, Clock, AlertCircle, Globe, Wand2, Copy, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'

function todayBR() {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date())
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${p.year}-${p.month}-${p.day}`
}

function slotState(horario) {
  const nowBR = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false
  }).format(new Date())
  if (horario < nowBR) return 'past'
  const [h, m] = horario.split(':').map(Number)
  const [nh, nm] = nowBR.split(':').map(Number)
  if ((h * 60 + m) - (nh * 60 + nm) <= 30) return 'next'
  return 'future'
}

export default function Dashboard() {
  // WR-06: same owner scope as the Queue — counts here link to the owner-filtered
  // /queue?date= view, so the fetched set must match what the user lands on.
  const currentUserId = pb.authStore.record?.id
  const ownerFilter = currentUserId ? pb.filter('owner = {:id}', { id: currentUserId }) : null

  const { data: prompts, loading: lPrompts, error: ePrompts, refetch: refetchPrompts } = useCollection('generated_prompts', { filter: ownerFilter })
  const { data: pages, loading: lPages } = useCollection('pages')
  const { data: slots, refetch: refetchSlots } = useCollection('posting_slots', { filter: 'status = "active"', sort: 'horario' })
  const { data: speeches, refetch: refetchSpeeches } = useCollection('speeches', { filter: 'use_count = 0 && status = "active"' })
  const { data: competitorRefs, refetch: refetchRefs } = useCollection('competitor_refs', { sort: '-created' })

  // All hooks must run before any early return (Rules of Hooks). useMemo is null-safe via `?? []`.
  const stats = useMemo(() => {
    const today = todayBR()

    const todayPrompts = (prompts ?? []).filter(p => pbDateOnly(p.production_date) === today)
    const pending = (prompts ?? []).filter(p => p.status === 'generated')
    const videoReady = (prompts ?? []).filter(p => p.status === 'video_ready')
    const posted = (prompts ?? []).filter(p => p.status === 'posted')
    const rejected = (prompts ?? []).filter(p => p.status === 'rejected')

    const byPage = (pages ?? []).map(page => {
      const pagePrompts = todayPrompts.filter(p => p.page_id === page.id)
      return {
        ...page,
        todayCount: pagePrompts.length,
        goal: page.daily_video_goal
      }
    })

    return {
      totalToday: todayPrompts.length,
      totalAll: (prompts ?? []).length,
      pending: pending.length,
      videoReady: videoReady.length,
      posted: posted.length,
      rejected: rejected.length,
      byPage,
      pages: (pages ?? []).length
    }
  }, [prompts, pages])

  if (lPrompts || lPages) return <LoadingState label="Carregando dashboard…" />
  if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />
  // ePages degrades silently — the byPage section just shows empty

  const today = todayBR()
  const todayGenerated = (prompts ?? []).filter(p => pbDateOnly(p.production_date) === today && p.status === 'generated').length

  const speechPoolCount = (speeches ?? []).length
  const speechBadgeClass = speechPoolCount > 200 ? 'text-brand-green bg-brand-green/10' : speechPoolCount >= 50 ? 'text-brand-yellow bg-brand-yellow/10' : 'text-brand-red bg-brand-red/10'

  const refCount = competitorRefs?.length ?? 0
  const lastRefDate = competitorRefs?.[0]?.created

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-gray-500 text-sm">Visão geral da produção</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { refetchPrompts(); refetchSlots(); refetchSpeeches(); refetchRefs(); }}
            className="btn-secondary flex items-center gap-2 text-sm"
          >
            <RefreshCw className="w-4 h-4" />
            Atualizar
          </button>
          <Link to="/generator" className="btn-primary flex items-center gap-2">
            <Wand2 className="w-4 h-4" />
            Gerar Prompt
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="card">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-brand-primary/10">
              <FileText className="w-5 h-5 text-brand-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats.totalToday}</p>
              <p className="text-xs text-gray-500">Prompts Hoje</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-brand-yellow/10">
              <Clock className="w-5 h-5 text-brand-yellow" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats.pending}</p>
              <p className="text-xs text-gray-500">Pendentes</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-brand-green/10">
              <CheckCircle className="w-5 h-5 text-brand-green" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats.posted}</p>
              <p className="text-xs text-gray-500">Postados</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-brand-accent/10">
              <Globe className="w-5 h-5 text-brand-accent" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats.pages}</p>
              <p className="text-xs text-gray-500">Páginas Ativas</p>
            </div>
          </div>
        </div>
      </div>

      {/* New blocks: Prontos para hoje, Pool de Falas, Competitor Refs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="card">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-brand-primary/10">
              <Copy className="w-5 h-5 text-brand-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold">{todayGenerated}</p>
              <p className="text-xs text-gray-500">
                {todayGenerated > 0 ? (
                  <Link to={`/queue?date=${today}`} className="text-brand-primary hover:underline">
                    {todayGenerated} prompts prontos para hoje →
                  </Link>
                ) : (
                  'Nenhum prompt gerado para hoje'
                )}
              </p>
            </div>
          </div>
          <p className="text-xs text-gray-400 mt-1">Prontos para hoje</p>
        </div>

        <div className="card">
          <h3 className="text-sm font-semibold text-gray-400 mb-1">Pool de Falas</h3>
          <span className={`text-2xl font-bold px-2 py-0.5 rounded ${speechBadgeClass}`}>{speechPoolCount}</span>
          <p className="text-xs text-gray-500 mt-1">{speechPoolCount} falas disponíveis</p>
        </div>

        <div className="card">
          <h3 className="text-sm font-semibold text-gray-400 mb-1">Referências de Concorrentes</h3>
          <p className="text-2xl font-bold">{refCount}</p>
          {lastRefDate && (
            <p className="text-xs text-gray-500 mt-1">Atualizado {new Date(lastRefDate).toLocaleDateString('pt-BR')}</p>
          )}
        </div>
      </div>

      {/* Production by Page */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4">Produção por Página (Hoje)</h2>
        {stats.byPage.length === 0 ? (
          <p className="text-gray-500 text-sm">Nenhuma página cadastrada. <Link to="/bulk" className="text-brand-primary hover:underline">Gerar Prompts</Link></p>
        ) : (
          <div className="space-y-3">
            {stats.byPage.map(page => (
              <div key={page.id} className="flex items-center gap-4">
                <div className="flex-1">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-sm font-medium">{page.page_name}</span>
                    <span className="text-xs text-gray-500">{page.todayCount}/{page.goal}</span>
                  </div>
                  <div className="w-full bg-dark-700 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all ${
                        page.todayCount >= page.goal ? 'bg-brand-green' : 'bg-brand-primary'
                      }`}
                      style={{ width: `${Math.min((page.todayCount / page.goal) * 100, 100)}%` }}
                    />
                  </div>
                </div>
                {page.todayCount >= page.goal && (
                  <CheckCircle className="w-4 h-4 text-brand-green flex-shrink-0" />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        <div className="card">
          <h3 className="text-sm font-semibold text-gray-400 mb-3">Slots do Dia</h3>
          <div className="space-y-2">
            {(slots ?? []).map((slot) => {
              const state = slotState(slot.horario)
              return (
                <div key={slot.id} className="flex items-center gap-2 text-sm">
                  <div className={`w-2 h-2 rounded-full ${state === 'past' ? 'bg-brand-green' : state === 'next' ? 'bg-brand-yellow' : 'bg-dark-500'}`} />
                  <span className={state === 'past' ? 'text-gray-600' : state === 'next' ? 'text-brand-yellow' : 'text-gray-400'}>
                    {slot.horario} — {slot.label || slot.horario}
                    {state === 'past' && <span className="text-xs ml-1">passou</span>}
                    {state === 'next' && <span className="text-xs ml-1">próximo</span>}
                  </span>
                </div>
              )
            })}
            {(slots ?? []).length === 0 && (
              <p className="text-xs text-gray-500">Nenhum slot ativo</p>
            )}
          </div>
        </div>

        <div className="card">
          <h3 className="text-sm font-semibold text-gray-400 mb-3">Resumo Total</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-400">Total prompts gerados</span>
              <span className="font-medium">{stats.totalAll}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Gerados (fila)</span>
              <span className="font-medium text-gray-400">{stats.pending}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Vídeo Pronto</span>
              <span className="font-medium text-brand-yellow">{stats.videoReady}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Postados</span>
              <span className="font-medium text-brand-green">{stats.posted}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Rejeitados</span>
              <span className="font-medium text-brand-red">{stats.rejected}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
