import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useT } from '../lib/i18n'

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

export function Modal({ title, onClose, children, footer }: ModalProps) {
  const t = useT()

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="hstack between" style={{ marginBottom: 18 }}>
          <h2 className="section-title">{title}</h2>
          <button type="button" className="btn ghost icon sm" onClick={onClose} aria-label={t('common.close')}>
            <X size={14} />
          </button>
        </div>
        {children}
        {footer ? (
          <div className="hstack gap-8" style={{ justifyContent: 'flex-end', marginTop: 22 }}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  )
}

interface ConfirmDialogProps {
  title: string
  text?: string | null
  confirmLabel: string
  cancelLabel: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  text,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={danger ? 'btn danger' : 'btn primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? <span className="spinner" /> : null}
            {confirmLabel}
          </button>
        </>
      }
    >
      {text ? <p className="prose">{text}</p> : null}
    </Modal>
  )
}
