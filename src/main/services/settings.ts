import { app } from 'electron'
import { EventEmitter } from 'node:events'
import { JsonStore } from '../storage/json-store'
import type { Settings } from '@shared/types'

const defaults: Settings = {
  schemaVersion: 1,
  onboardingComplete: false,
  language: 'en',
  general: {
    startOnBoot: false,
    minimizeToTray: true,
    launchMaximized: false,
    restoreLastSection: true
  },
  appearance: {
    theme: 'obsidian',
    reduceMotion: false,
    compactMode: false,
    showArtwork: true
  },
  downloads: {
    directory: app.getPath('downloads'),
    askWhereToSave: false,
    maxConcurrent: 2
  },
  notifications: {
    enabled: true,
    updateChecks: true,
    requestUpdates: true
  },
  security: {
    confirmUnverifiedDownloads: true,
    warnOnFlagged: true,
    showHashesByDefault: false
  },
  ai: {
    provider: 'none',
    ollama: {
      baseUrl: 'http://127.0.0.1:11434',
      model: null
    },
    cloud: {
      providerId: 'openai',
      model: 'gpt-4o-mini'
    }
  },
  adminMode: false,
  lastSection: 'discover'
}

class SettingsService extends EventEmitter {
  private store: JsonStore<Settings>

  constructor() {
    super()
    this.store = new JsonStore<Settings>('settings.json', defaults)
    this.migrate()
  }

  private migrate(): void {
    const current = this.store.get()
    if (current.schemaVersion !== defaults.schemaVersion) {
      this.store.patch({ schemaVersion: defaults.schemaVersion })
    }
    // Repair the download directory when a stored path no longer exists or is empty.
    if (!current.downloads.directory || current.downloads.directory.trim() === '') {
      this.store.patch({ downloads: { ...current.downloads, directory: app.getPath('downloads') } })
    }
  }

  get(): Settings {
    return this.store.get()
  }

  update(patch: Record<string, unknown>): Settings {
    const next = this.store.patch(patch)
    this.store.flush()
    this.emit('changed', next)
    return next
  }

  reset(): Settings {
    const next = this.store.reset()
    this.store.flush()
    this.emit('changed', next)
    return next
  }

  flush(): void {
    this.store.flush()
  }
}

export const settingsService = new SettingsService()
export type { SettingsService }
