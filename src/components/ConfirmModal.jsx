import { X } from 'lucide-react'

export default function ConfirmModal({
  title = 'Confirmar',
  message,
  details,
  confirmLabel = 'Confirmar',
  danger = false,
  onConfirm,
  onCancel,
}) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onCancel}>
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        <div className="space-y-3">
          <p className="text-sm text-gray-200">{message}</p>

          {details && (
            <div className="bg-brand-yellow/10 text-brand-yellow rounded-lg p-3 text-sm">
              {details}
            </div>
          )}
        </div>

        <div className="flex gap-3 mt-5">
          <button onClick={onCancel} className="btn-secondary flex-1">
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 ${danger ? 'btn-danger' : 'btn-primary'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
