import { create } from 'zustand'
import type { DiskInfo, DownloadItem, DownloadRequest } from '@shared/types'
import { bridge, errorMessage } from '../lib/bridge'
import { notify } from './toast'

interface DownloadsState {
  items: DownloadItem[]
  disk: DiskInfo | null
  loading: boolean
  load: () => Promise<void>
  refreshDisk: () => Promise<void>
  start: (request: DownloadRequest) => Promise<DownloadItem | null>
  pause: (id: string) => Promise<void>
  resume: (id: string) => Promise<void>
  cancel: (id: string) => Promise<void>
  remove: (id: string) => Promise<void>
  openFile: (id: string) => Promise<void>
  reveal: (id: string) => Promise<void>
  clearCompleted: () => Promise<void>
}

let subscribed = false

export const useDownloadsStore = create<DownloadsState>((set, get) => ({
  items: [],
  disk: null,
  loading: true,

  load: async () => {
    if (!subscribed) {
      subscribed = true
      bridge.downloads.onChanged((items) => set({ items }))
    }
    try {
      const [items, disk] = await Promise.all([bridge.downloads.list(), bridge.downloads.diskInfo()])
      set({ items, disk, loading: false })
    } catch {
      set({ loading: false })
    }
  },

  refreshDisk: async () => {
    try {
      set({ disk: await bridge.downloads.diskInfo() })
    } catch {
      /* disk information is informational only */
    }
  },

  start: async (request) => {
    try {
      const item = await bridge.downloads.start(request)
      const items = await bridge.downloads.list()
      set({ items })
      return item
    } catch (error) {
      notify({ kind: 'error', title: 'SOURCE', text: errorMessage(error, 'The download could not be started.') })
      return null
    }
  },

  pause: async (id) => {
    await bridge.downloads.pause(id)
  },

  resume: async (id) => {
    await bridge.downloads.resume(id)
  },

  cancel: async (id) => {
    await bridge.downloads.cancel(id)
  },

  remove: async (id) => {
    await bridge.downloads.remove(id)
    set({ items: get().items.filter((item) => item.id !== id) })
  },

  openFile: async (id) => {
    const result = await bridge.downloads.openFile(id)
    if (!result.ok && result.error) {
      notify({ kind: 'error', title: 'SOURCE', text: result.error })
    }
  },

  reveal: async (id) => {
    await bridge.downloads.reveal(id)
  },

  clearCompleted: async () => {
    await bridge.downloads.clearCompleted()
    const items = await bridge.downloads.list()
    set({ items })
  }
}))
