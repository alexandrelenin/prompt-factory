import { useState, useEffect } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Globe, User, MapPin, MessageSquare,
  Shirt, Settings, Wand2, Zap, History, Calendar,
  Menu, X, Factory, Play, LogOut, Clock, Bot, Cpu, FileOutput, ShieldCheck, Image, UserCog, Users, KeyRound, AlertTriangle
} from 'lucide-react'
import pb from '../lib/pb'
import { providerKeyAlert } from '../lib/providerKeyAlert'
import ErrorBoundary from './ErrorBoundary'

const API_URL = window.location.hostname === 'localhost' ? 'http://localhost:3050' : window.location.origin
const HEALTH_POLL_MS = 10 * 60 * 1000

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/generator', icon: Wand2, label: 'Prompt Generator' },
  { path: '/imagens', icon: Image, label: 'Imagens' },
  { path: '/bulk', icon: Zap, label: 'Bulk Vídeo' },
  { path: '/pages', icon: Globe, label: 'Pages', adminOnly: true },
  { path: '/personas', icon: User, label: 'Personas', adminOnly: true },
  { path: '/scenarios', icon: MapPin, label: 'Scenarios', adminOnly: true },
  { path: '/speeches', icon: MessageSquare, label: 'Speeches', adminOnly: true },
  { path: '/outfits', icon: Shirt, label: 'Outfits', adminOnly: true },
  { path: '/technical', icon: Settings, label: 'Technical Specs', adminOnly: true },
  { path: '/slots', icon: Clock, label: 'Slots', adminOnly: true },
  { path: '/ai-prompts', icon: Bot, label: 'Prompts IA', adminOnly: true },
  { path: '/ai-providers', icon: Cpu, label: 'Modelos IA', adminOnly: true },
  { path: '/ai-reviewer', icon: ShieldCheck, label: 'Revisor IA', adminOnly: true },
  { path: '/export-templates', icon: FileOutput, label: 'Templates Export', adminOnly: true },
  { path: '/usuarios', icon: Users, label: 'Usuários', adminOnly: true },
  { path: '/api-keys', icon: KeyRound, label: 'Chaves de API', adminOnly: true },
  { path: '/history', icon: History, label: 'Prompts History' },
  { path: '/queue', icon: Play, label: 'Production Queue' },
  { path: '/calendar', icon: Calendar, label: 'Production Calendar' },
  { path: '/minha-conta', icon: UserCog, label: 'Minha conta' },
]

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  // Auth-tick forces re-render whenever authStore changes (login/logout/token expiry).
  // Pattern mirrors RequireAuth.jsx — subscribe once, clean up on unmount.
  const [, setAuthTick] = useState(0)
  useEffect(() => {
    const unsub = pb.authStore.onChange(() => setAuthTick(t => t + 1))
    return () => unsub()
  }, [])
  // A07: faixa vermelha quando o servidor diz que a chave do provider de IA foi recusada.
  // Falha ao buscar o health não mostra nada (não confundir rede instável com chave vencida).
  const [keyAlert, setKeyAlert] = useState(null)
  useEffect(() => {
    let alive = true
    const load = () => fetch(`${API_URL}/api/health`)
      .then(r => (r.ok ? r.json() : null))
      .then(h => { if (alive) setKeyAlert(providerKeyAlert(h)) })
      .catch(() => {})
    load()
    const id = setInterval(load, HEALTH_POLL_MS)
    return () => { alive = false; clearInterval(id) }
  }, [])
  const navigate = useNavigate()
  const userEmail = pb.authStore.record?.email || ''
  const userRole = pb.authStore.record?.role  // 'admin' | 'funcionario' | undefined
  const visibleNavItems = navItems.filter(item => !item.adminOnly || userRole === 'admin')

  function handleLogout() {
    pb.authStore.clear()
    navigate('/login')
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-dark-800 border-r border-dark-600 transform transition-transform lg:translate-x-0 flex flex-col ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 px-5 py-4 border-b border-dark-600">
          <Factory className="w-7 h-7 text-brand-primary" />
          <div>
            <h1 className="text-lg font-bold text-white">Prompt Factory</h1>
            <p className="text-xs text-gray-500">Veo3 Production</p>
          </div>
          <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1 overflow-y-auto flex-1">
          {visibleNavItems.map(item => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-primary/10 text-brand-primary'
                    : 'text-gray-400 hover:text-white hover:bg-dark-700'
                }`
              }
            >
              <item.icon className="w-4.5 h-4.5" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="px-3 py-3 border-t border-dark-600 mt-auto">
          {userEmail && (
            <NavLink
              to="/minha-conta"
              onClick={() => setSidebarOpen(false)}
              className="block text-xs text-gray-500 hover:text-brand-primary truncate mb-2 transition-colors"
              title={userEmail}
            >
              {userEmail}
            </NavLink>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:text-brand-red hover:bg-dark-700 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <header className="sticky top-0 z-30 bg-dark-900/80 backdrop-blur-sm border-b border-dark-600 px-5 py-3 lg:hidden">
          <button onClick={() => setSidebarOpen(true)}>
            <Menu className="w-6 h-6" />
          </button>
        </header>
        {keyAlert && (
          <div role="alert" className="flex items-center gap-2 bg-red-900/60 border-b border-red-700 px-6 py-3 text-sm text-red-100">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-300" />
            <span>{keyAlert}</span>
          </div>
        )}
        <div className="p-6">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
    </div>
  )
}
