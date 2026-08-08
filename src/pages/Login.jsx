import { useState } from 'react'
import { useNavigate, useLocation, useSearchParams, Navigate } from 'react-router-dom'
import { Factory, Loader2 } from 'lucide-react'
import pb from '../lib/pb'

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Where to land after login. CONTEXT.md decision: location.state.from wins
  // over ?next= so React Router's idiomatic redirect path takes precedence,
  // but we still honor ?next= for direct deep-link entry (e.g. an email link).
  const fromLocation = location.state?.from
  const nextParam = searchParams.get('next')
  const next = fromLocation
    ? `${fromLocation.pathname || '/'}${fromLocation.search || ''}`
    : (nextParam || '/')

  // Aviso passado por outra tela via navigate('/login', { state: { notice } }).
  // Hoje só a /minha-conta usa, depois da troca de senha (G-3).
  const notice = location.state?.notice || ''

  // Already authenticated → redirect away (covers re-visiting /login on a live session).
  if (pb.authStore.isValid) {
    return <Navigate to={next} replace />
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const auth = await pb.collection('users').authWithPassword(email, password)
      // G-4: authWithPassword NÃO olha o campo `active`. Sem esta checagem a
      // pessoa desativada entra e cai num app que responde 0 registros em tudo,
      // com cara de quebrado em vez de bloqueado.
      if (auth?.record?.active !== true) {
        pb.authStore.clear()
        setError('Conta desativada. Fale com o administrador.')
        setSubmitting(false)
        return
      }
      navigate(next, { replace: true })
    } catch (err) {
      // PocketBase returns 400 for bad credentials (same code for "no such email"
      // and "wrong password" — that consistency is what anti-enumeration relies on).
      // Anything else (network error, 5xx) gets the generic connectivity message.
      if (err?.status === 400) {
        setError('Email ou senha inválidos')
      } else {
        setError('Não foi possível conectar. Tente novamente em alguns segundos.')
      }
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-dark-900 flex items-center justify-center p-4">
      <div className="bg-dark-800 border border-dark-600 rounded-xl p-6 w-full max-w-sm shadow-lg">
        <div className="flex items-center gap-3 mb-6">
          <Factory className="w-8 h-8 text-brand-primary" />
          <div>
            <h1 className="text-2xl font-bold text-white">Prompt Factory</h1>
            <p className="text-xs text-gray-500">Veo3 Production</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-gray-300 mb-1">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="voce@example.com"
              className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:border-brand-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-gray-300 mb-1">
              Senha
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:border-brand-primary focus:outline-none"
            />
          </div>
          {notice && !error && (
            <p className="text-sm text-brand-primary" role="status">{notice}</p>
          )}
          {error && <p className="text-sm text-brand-red" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-brand-primary hover:bg-brand-secondary text-dark-900 font-medium text-sm rounded-lg py-2.5 transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  )
}
