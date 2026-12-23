import { create } from 'zustand'
import type { Language, Settings } from '@shared/types'
import { bridge, errorMessage } from '../lib/bridge'
import { translate } from '../lib/i18n'
import { notify } from './toast'

/**
 * Applies everything that lives outside the React tree: the theme class on
 * `<body>`, the motion/compact switches and the document language.
 */
export function applySettings(settings: Settings): void {
  const body = document.body
  body.classList.remove('theme-obsidian', 'theme-midnight', 'theme-graphite')
  body.classList.add(`theme-${settings.appearance.theme}`)
  body.classList.toggle('reduce-motion', settings.appearance.reduceMotion)
  body.classList.toggle('compact', settings.appearance.compactMode)
  document.documentElement.lang = settings.language
}

interface SettingsState {
  settings: Settings | null
  loading: boolean
  load: () => Promise<void>
  update: (patch: Record<string, unknown>) => Promise<boolean>
  reset: () => Promise<void>
}

let subscribed = false

export const useSettingsStore = create<SettingsState>((set, get) => {
  const language = (): Language => get().settings?.language ?? 'en'

  return {
    settings: null,
    loading: true,

    load: async () => {
      if (!subscribed) {
        subscribed = true
        bridge.settings.onChanged((settings) => {
          applySettings(settings)
          set({ settings })
        })
      }
      try {
        const settings = await bridge.settings.get()
        applySettings(settings)
        set({ settings, loading: false })
      } catch (error) {
        set({ loading: false })
        notify({
          kind: 'error',
          title: translate('en', 'meta.appName'),
          text: errorMessage(error, translate('en', 'errors.loadFailed'))
        })
      }
    },

    update: async (patch) => {
      try {
        const settings = await bridge.settings.update(patch)
        applySettings(settings)
        set({ settings })
        return true
      } catch (error) {
        notify({
          kind: 'error',
          title: translate(language(), 'meta.appName'),
          text: errorMessage(error, translate(language(), 'errors.generic'))
        })
        return false
      }
    },

    reset: async () => {
      try {
        const settings = await bridge.settings.reset()
        applySettings(settings)
        set({ settings })
      } catch (error) {
        notify({
          kind: 'error',
          title: translate(language(), 'meta.appName'),
          text: errorMessage(error, translate(language(), 'errors.generic'))
        })
      }
    }
  }
})
