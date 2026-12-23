import { create } from 'zustand'
import type { AIStatus, OllamaCatalogModel, OllamaStatus } from '@shared/types'
import { bridge } from '../lib/bridge'

interface AIState {
  status: AIStatus | null
  ollama: OllamaStatus | null
  catalog: OllamaCatalogModel[]
  loading: boolean
  load: () => Promise<void>
  refreshOllama: () => Promise<OllamaStatus | null>
  loadCatalog: () => Promise<void>
}

export const useAIStore = create<AIState>((set) => ({
  status: null,
  ollama: null,
  catalog: [],
  loading: true,

  load: async () => {
    try {
      const [status, ollama] = await Promise.all([bridge.ai.status(), bridge.ai.ollamaStatus()])
      set({ status, ollama, loading: false })
    } catch {
      set({ loading: false })
    }
  },

  refreshOllama: async () => {
    try {
      const ollama = await bridge.ai.ollamaStatus()
      set({ ollama })
      const status = await bridge.ai.status()
      set({ status })
      return ollama
    } catch {
      return null
    }
  },

  loadCatalog: async () => {
    try {
      set({ catalog: await bridge.ai.ollamaCatalog() })
    } catch {
      /* the curated catalogue is a nicety, not a requirement */
    }
  }
}))
