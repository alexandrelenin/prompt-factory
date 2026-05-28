import { useMemo } from 'react'
import { useCollection } from '../lib/useCollection'
import { pbDateOnly } from '../lib/dates'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import { FileText, CheckCircle, Clock, AlertCircle, Globe, Wand2 } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function Dashboard() {
  const { data: prompts, loading: lPrompts, error: ePrompts, refetch: refetchPrompts } = useCollection('generated_prompts')
  const { data: pages, loading: lPages } = useCollection('pages')

  // All hooks must run before any early return (Rules of Hooks). useMemo is null-safe via `?? []`.
  const stats = useMemo(() => {
    const today = new Date().toISOString().split('T')[0]

    const todayPrompts = (prompts ?? []).filter(p => pbDateOnly(p.production_date) === today)
    const pending = (prompts ?? []).filter(p => p.status === 'generated' || p.status === 'draft')
    const used = (prompts ?? []).filter(p => p.status === 'used')
    const approved = (prompts ?? []).filter(p => p.status === 'approved')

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
      used: used.length,
      approved: approved.length,
      byPage,
      pages: (pages ?? []).length
    }
  }, [prompts, pages])

  if (lPrompts || lPages) return <LoadingState label="Carregando dashboard…" />
  if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />
  // ePages degrades silently — the byPage section just shows empty

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-gray-500 text-sm">Visão geral da produção</p>
        </div>
        <Link to="/generator" className="btn-primary flex items-center gap-2">
          <Wand2 className="w-4 h-4" />
          Gerar Prompt
        </Link>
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
              <p className="text-2xl font-bold">{stats.used}</p>
              <p className="text-xs text-gray-500">Usados</p>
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

      {/* Production by Page */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4">Produção por Página (Hoje)</h2>
        {stats.byPage.length === 0 ? (
          <p className="text-gray-500 text-sm">Nenhuma página cadastrada</p>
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
            {['08:00 — leve/conexão', '11:30 — curiosidade', '14:00 — emocional', '16:30 — romântico', '20:00 — sedutor'].map((slot, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <div className={`w-2 h-2 rounded-full ${i <= Math.floor(new Date().getHours() / 4) ? 'bg-brand-green' : 'bg-dark-500'}`} />
                <span className="text-gray-300">{slot}</span>
              </div>
            ))}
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
              <span className="text-gray-400">Aprovados</span>
              <span className="font-medium text-brand-green">{stats.approved}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Usados</span>
              <span className="font-medium text-brand-primary">{stats.used}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Pendentes</span>
              <span className="font-medium text-brand-yellow">{stats.pending}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
