import { Loader2 } from 'lucide-react'

export default function LoadingState({ label }) {
  return (
    <div className="card text-center py-8">
      <Loader2 className="w-6 h-6 text-brand-primary animate-spin mx-auto mb-3" />
      <p className="text-sm text-gray-400">{label || 'Carregando…'}</p>
    </div>
  )
}
