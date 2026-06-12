import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCollection } from '../lib/useCollection'
import { useRealtimeCollection } from '../lib/realtime'
import pb from '../lib/pb'
import { pbDateOnly } from '../lib/dates'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import { ChevronLeft, ChevronRight, CheckCircle, Clock } from 'lucide-react'

function todayBR() {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date())
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${p.year}-${p.month}-${p.day}`
}

export default function ProductionCalendar() {
  const [currentDate, setCurrentDate] = useState(new Date())

  // WR-06: fetch with the SAME owner scope as the realtime subscription below and
  // the Queue — otherwise admin sessions display other users' records that the
  // subscription excludes (stale grid) and day counts disagree with /queue?date=.
  const currentUserId = pb.authStore.record?.id
  const ownerFilter = currentUserId ? pb.filter('owner = {:id}', { id: currentUserId }) : null

  const { data: prompts, loading: lPrompts, error: ePrompts, refetch: refetchPrompts } = useCollection('generated_prompts', { filter: ownerFilter })
  const { data: pages, loading: lPages } = useCollection('pages')

  const navigate = useNavigate()

  useRealtimeCollection('generated_prompts', {
    filter: ownerFilter,
    onEvent: refetchPrompts,
    onConnect: refetchPrompts,
  })

  if (lPrompts || lPages) return <LoadingState label="Carregando calendário…" />
  if (ePrompts) return <ErrorState message={ePrompts.message} onRetry={refetchPrompts} />

  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const firstDayOfWeek = new Date(year, month, 1).getDay()

  const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
  const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

  function prevMonth() {
    setCurrentDate(new Date(year, month - 1, 1))
  }
  function nextMonth() {
    setCurrentDate(new Date(year, month + 1, 1))
  }

  function getDatePrompts(day) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    return (prompts ?? []).filter(p => pbDateOnly(p.production_date) === dateStr)
  }

  const today = todayBR()
  const totalGoal = (pages ?? []).filter(p => p.status === 'active').reduce((sum, p) => sum + (p.daily_video_goal || 0), 0)

  const days = []
  for (let i = 0; i < firstDayOfWeek; i++) {
    days.push(null)
  }
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(d)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Production Calendar</h1>
          <p className="text-gray-500 text-sm">Meta diária: {totalGoal} prompts ({(pages ?? []).filter(p => p.status === 'active').length} páginas ativas)</p>
        </div>
      </div>

      {/* Month Navigation */}
      <div className="card mb-4">
        <div className="flex items-center justify-between">
          <button onClick={prevMonth} className="p-2 hover:bg-dark-600 rounded-lg"><ChevronLeft className="w-5 h-5" /></button>
          <h2 className="text-lg font-bold">{monthNames[month]} {year}</h2>
          <button onClick={nextMonth} className="p-2 hover:bg-dark-600 rounded-lg"><ChevronRight className="w-5 h-5" /></button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="card">
        <div className="grid grid-cols-7 gap-1">
          {/* Headers */}
          {dayNames.map(day => (
            <div key={day} className="text-center text-xs font-medium text-gray-500 py-2">{day}</div>
          ))}

          {/* Days */}
          {days.map((day, idx) => {
            if (!day) return <div key={`empty-${idx}`} className="p-2" />

            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
            const dayPrompts = getDatePrompts(day)
            const isToday = dateStr === today
            const isFuture = dateStr > today
            const achieved = dayPrompts.length >= totalGoal && totalGoal > 0

            return (
              <div
                key={day}
                onClick={() => navigate(`/queue?date=${dateStr}`)}
                className={`p-2 rounded-lg min-h-[80px] border cursor-pointer transition ${
                  isToday ? 'border-brand-primary bg-brand-primary/5 hover:bg-brand-primary/10' :
                  'border-dark-600 hover:border-brand-primary/50 hover:bg-dark-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-xs font-medium ${isToday ? 'text-brand-primary' : 'text-gray-400'}`}>{day}</span>
                  {achieved && <CheckCircle className="w-3 h-3 text-brand-green" />}
                </div>
                {dayPrompts.length > 0 && (
                  <div className="space-y-0.5">
                    <div className={`text-xs font-bold ${achieved ? 'text-brand-green' : 'text-brand-primary'}`}>
                      {dayPrompts.length}/{totalGoal}
                    </div>
                    <div className="w-full bg-dark-700 rounded-full h-1">
                      <div
                        className={`h-1 rounded-full ${achieved ? 'bg-brand-green' : 'bg-brand-primary'}`}
                        style={{ width: `${Math.min((dayPrompts.length / totalGoal) * 100, 100)}%` }}
                      />
                    </div>
                    <div className="flex gap-0.5 flex-wrap mt-0.5">
                      {dayPrompts.filter(p => p.status === 'posted').length > 0 && (
                        <span className="text-[9px] px-1 bg-brand-green/20 text-brand-green rounded">
                          {dayPrompts.filter(p => p.status === 'posted').length} postados
                        </span>
                      )}
                    </div>
                  </div>
                )}
                {isFuture && dayPrompts.length === 0 && (
                  <Clock className="w-3 h-3 text-dark-500 mt-1" />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex gap-4 mt-4 text-xs text-gray-500">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded bg-brand-green" />
          <span>Meta atingida</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded bg-brand-primary" />
          <span>Em progresso</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded border border-brand-primary" />
          <span>Hoje</span>
        </div>
      </div>
    </div>
  )
}
