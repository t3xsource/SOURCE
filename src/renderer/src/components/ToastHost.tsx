import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useToastStore, type ToastKind } from '../store/toast'

const ICONS: Record<ToastKind, typeof Info> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertTriangle
}

const CLASS: Record<ToastKind, string> = {
  info: 'toast',
  success: 'toast success',
  warning: 'toast',
  error: 'toast error'
}

export function ToastHost() {
  const toasts = useToastStore((state) => state.toasts)
  const dismiss = useToastStore((state) => state.dismiss)

  if (toasts.length === 0) return null

  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((toast) => {
        const Icon = ICONS[toast.kind]
        return (
          <div key={toast.id} className={CLASS[toast.kind]}>
            <Icon size={16} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="toast-title">{toast.title}</div>
              {toast.text ? <div className="toast-text">{toast.text}</div> : null}
            </div>
            <button
              type="button"
              className="btn ghost icon sm"
              onClick={() => dismiss(toast.id)}
              aria-label="Close"
            >
              <X size={13} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
