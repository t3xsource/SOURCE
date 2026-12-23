import { create } from 'zustand'

export type ToastKind = 'info' | 'success' | 'error' | 'warning'

export interface Toast {
  id: string
  kind: ToastKind
  title: string
  text: string | null
}

interface ToastInput {
  kind?: ToastKind
  title: string
  text?: string | null
}

interface ToastState {
  toasts: Toast[]
  push: (input: ToastInput) => string
  dismiss: (id: string) => void
}

let sequence = 0

/** Transient feedback shown in the bottom-right corner of the window. */
export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: ({ kind = 'info', title, text = null }) => {
    const id = `toast-${++sequence}`
    set({ toasts: [...get().toasts, { id, kind, title, text }] })
    const ttl = kind === 'error' ? 9000 : kind === 'warning' ? 7000 : 4500
    window.setTimeout(() => {
      set({ toasts: get().toasts.filter((toast) => toast.id !== id) })
    }, ttl)
    return id
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((toast) => toast.id !== id) })
}))

/** Convenience for non-React code paths. */
export function notify(input: ToastInput): string {
  return useToastStore.getState().push(input)
}
