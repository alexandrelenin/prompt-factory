import { AlertCircle } from 'lucide-react'

export default function ErrorState({ message, onRetry }) {
  return (
    <div className="card text-center py-12 border border-brand-red/30">
      <AlertCircle className="w-10 h-10 text-brand-red mx-auto mb-3" />
      <h3 className="text-lg font-bold text-white mb-2">Não foi possível carregar</h3>
      <p className="text-sm text-gray-400 mb-6">
        {message}. Verifique sua conexão e tente novamente.
      </p>
      {onRetry && (
        <button onClick={onRetry} className="btn-primary">
          Tentar novamente
        </button>
      )}
    </div>
  )
}
