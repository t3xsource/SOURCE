import { create } from 'zustand'
import type { LibraryEntry, LibrarySnapshot } from '@shared/types'
import { bridge, errorMessage } from '../lib/bridge'
import { notify } from './toast'

interface LibraryState {
  snapshot: LibrarySnapshot | null
  loading: boolean
  load: () => Promise<void>
  reload: () => Promise<void>
  toggleSaved: (softwareId: string) => Promise<void>
  toggleFavorite: (softwareId: string) => Promise<void>
  recordView: (softwareId: string) => Promise<void>
  clearHistory: () => Promise<void>
  reconcile: () => Promise<void>
  entry: (softwareId: string) => LibraryEntry | undefined
}

let subscribed = false

export const useLibraryStore = create<LibraryState>((set, get) => ({
  snapshot: null,
  loading: true,

  load: async () => {
    if (!subscribed) {
      subscribed = true
      bridge.library.onChanged((snapshot) => set({ snapshot }))
    }
    try {
      const snapshot = await bridge.library.snapshot()
      set({ snapshot, loading: false })
    } catch {
      set({ loading: false })
    }
  },

  reload: async () => {
    try {
      const snapshot = await bridge.library.reconcile()
      set({ snapshot })
    } catch (error) {
      notify({ kind: 'error', title: 'SOURCE', text: errorMessage(error, 'Library could not be refreshed.') })
    }
  },

  toggleSaved: async (softwareId) => {
    try {
      await bridge.library.toggleSaved(softwareId)
      const snapshot = await bridge.library.snapshot()
      set({ snapshot })
    } catch (error) {
      notify({ kind: 'error', title: 'SOURCE', text: errorMessage(error, 'Library could not be updated.') })
    }
  },

  toggleFavorite: async (softwareId) => {
    try {
      await bridge.library.toggleFavorite(softwareId)
      const snapshot = await bridge.library.snapshot()
      set({ snapshot })
    } catch (error) {
      notify({ kind: 'error', title: 'SOURCE', text: errorMessage(error, 'Library could not be updated.') })
    }
  },

  recordView: async (softwareId) => {
    try {
      await bridge.library.recordView(softwareId)
    } catch {
      /* viewing history is best-effort and never blocks the interface */
    }
  },

  clearHistory: async () => {
    try {
      await bridge.library.clearRecentlyViewed()
      const snapshot = await bridge.library.snapshot()
      set({ snapshot })
    } catch (error) {
      notify({ kind: 'error', title: 'SOURCE', text: errorMessage(error, 'History could not be cleared.') })
    }
  },

  reconcile: async () => {
    const snapshot = await get().reload()
    return snapshot
  },

  entry: (softwareId) => get().snapshot?.entries.find((item) => item.softwareId === softwareId)
}))
