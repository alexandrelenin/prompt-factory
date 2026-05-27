import { Component } from 'react'
import { AlertOctagon } from 'lucide-react'

// The only class component in the repo — required by React's ErrorBoundary API.
// Sits inside <Layout/> wrapping <Outlet/> so the sidebar persists on a render
// throw and `useNavigate` stays mounted for the fallback CTA. Auth gate
// (<RequireAuth/>) sits OUTSIDE so a thrown render doesn't kick the user to /login.
export default class ErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError(_error) {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    // No external telemetry in v1 — DevTools is enough for Alex.
    console.error('[ErrorBoundary]', error, info?.componentStack)
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <div className="min-h-screen bg-dark-900 flex items-center justify-center p-8">
        <div className="card text-center max-w-md">
          <AlertOctagon className="w-12 h-12 text-brand-red mx-auto mb-4" />
          <h2 className="text-lg font-bold text-white mb-2">Algo deu errado nesta tela</h2>
          <p className="text-sm text-gray-400 mb-6">
            O erro foi registrado. Recarregue a página ou volte para o início.
          </p>
          <div className="flex gap-3 justify-center">
            <button onClick={() => window.location.reload()} className="btn-primary">
              Recarregar página
            </button>
            <button onClick={() => window.location.assign('/prompt-factory/')} className="btn-secondary">
              Voltar para o Dashboard
            </button>
          </div>
        </div>
      </div>
    )
  }
}
