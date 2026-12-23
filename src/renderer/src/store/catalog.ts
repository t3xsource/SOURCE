import { create } from 'zustand'
import type { CatalogStatus, CategoryCount, CollectionView, HomeFeed } from '@shared/types'
import { bridge } from '../lib/bridge'

interface CatalogState {
  home: HomeFeed | null
  homeError: string | null
  homeLoading: boolean
  categories: CategoryCount[]
  collections: CollectionView[]
  status: CatalogStatus | null
  loadHome: (force?: boolean) => Promise<void>
  loadCategories: () => Promise<void>
  loadCollections: (force?: boolean) => Promise<void>
  loadStatus: () => Promise<void>
  invalidate: () => void
  refresh: () => Promise<void>
}

export const useCatalogStore = create<CatalogState>((set, get) => ({
  home: null,
  homeError: null,
  homeLoading: false,
  categories: [],
  collections: [],
  status: null,

  loadHome: async (force = false) => {
    if (get().home && !force) return
    set({ homeLoading: true, homeError: null })
    try {
      set({ home: await bridge.catalog.home(), homeLoading: false })
    } catch (error) {
      set({
        homeError: error instanceof Error ? error.message : 'The catalogue could not be loaded.',
        homeLoading: false
      })
    }
  },

  loadCategories: async () => {
    try {
      set({ categories: await bridge.catalog.categories() })
    } catch {
      /* category counts degrade to zero, which the UI treats as unknown */
    }
  },

  loadCollections: async (force = false) => {
    if (get().collections.length > 0 && !force) return
    try {
      set({ collections: await bridge.catalog.collections() })
    } catch {
      /* collections are optional curation */
    }
  },

  loadStatus: async () => {
    try {
      set({ status: await bridge.catalog.status() })
    } catch {
      /* status is diagnostic */
    }
  },

  invalidate: () => set({ home: null }),

  refresh: async () => {
    const status = await bridge.catalog.refresh()
    set({ status, home: null, collections: [] })
    await Promise.all([get().loadHome(true), get().loadCategories(), get().loadCollections(true)])
  }
}))
