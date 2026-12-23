import { EventEmitter } from 'node:events'
import { JsonStore } from '../storage/json-store'
import { catalog } from './catalog'
import type { InstalledApp, LibraryEntry, LibrarySnapshot } from '@shared/types'

interface LibraryStoreFile {
  schemaVersion: number
  entries: Record<string, LibraryEntry>
  recentlyViewed: string[]
}

const storeDefaults: LibraryStoreFile = {
  schemaVersion: 1,
  entries: {},
  recentlyViewed: []
}

const MAX_RECENT = 30

/** Loose normalisation used only for matching an installed program to an entry. */
function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(x64|x86|64-bit|32-bit|installer|setup|portable|app)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
}

function emptyEntry(softwareId: string): LibraryEntry {
  return {
    softwareId,
    saved: false,
    favorite: false,
    downloadedAt: null,
    downloadedVersion: null,
    installedAt: null,
    installedVersion: null,
    installLocation: null,
    lastViewedAt: null
  }
}

/**
 * Personal library.
 *
 * SOURCE always keeps "saved", "downloaded" and "installed" separate: saving a
 * project is a bookmark, downloading a file is a past action and installed
 * software is confirmed against the operating system's own records.
 */
export class LibraryService extends EventEmitter {
  private readonly store: JsonStore<LibraryStoreFile>

  constructor() {
    super()
    this.store = new JsonStore<LibraryStoreFile>('library.json', storeDefaults)
  }

  private commit(): void {
    this.store.flush()
    this.emit('changed', this.snapshot())
  }

  private entry(id: string, create = false): LibraryEntry | undefined {
    const file = this.store.get()
    if (!file.entries[id] && create) file.entries[id] = emptyEntry(id)
    return file.entries[id]
  }

  private pruneEmpty(): void {
    const file = this.store.get()
    for (const [id, entry] of Object.entries(file.entries)) {
      const empty =
        !entry.saved &&
        !entry.favorite &&
        !entry.downloadedAt &&
        !entry.installedAt &&
        !entry.lastViewedAt
      if (empty) delete file.entries[id]
    }
  }

  snapshot(): LibrarySnapshot {
    const file = this.store.get()
    const entries = Object.values(file.entries)
    return { entries, recentlyViewed: [...file.recentlyViewed] }
  }

  /** Persists any pending changes; called during application shutdown. */
  flush(): void {
    this.store.flush()
  }

  toggleSaved(id: string): LibraryEntry {
    const entry = this.entry(id, true) as LibraryEntry
    entry.saved = !entry.saved
    this.pruneEmpty()
    this.commit()
    return this.entry(id) ?? emptyEntry(id)
  }

  toggleFavorite(id: string): LibraryEntry {
    const entry = this.entry(id, true) as LibraryEntry
    entry.favorite = !entry.favorite
    this.pruneEmpty()
    this.commit()
    return this.entry(id) ?? emptyEntry(id)
  }

  recordView(id: string): void {
    const file = this.store.get()
    const entry = this.entry(id, true) as LibraryEntry
    entry.lastViewedAt = new Date().toISOString()
    file.recentlyViewed = [id, ...file.recentlyViewed.filter((value) => value !== id)].slice(0, MAX_RECENT)
    this.store.flush()
    this.emit('changed', this.snapshot())
  }

  clearRecentlyViewed(): void {
    const file = this.store.get()
    file.recentlyViewed = []
    this.store.flush()
    this.emit('changed', this.snapshot())
  }

  /** Called when a download finishes, so the Library can show what was fetched. */
  markDownloaded(id: string, version: string | null): void {
    const entry = this.entry(id, true) as LibraryEntry
    entry.downloadedAt = new Date().toISOString()
    entry.downloadedVersion = version
    this.commit()
  }

  markInstalled(id: string, version: string | null, location: string | null): void {
    const entry = this.entry(id, true) as LibraryEntry
    entry.installedAt = entry.installedAt ?? new Date().toISOString()
    entry.installedVersion = version
    entry.installLocation = location
    this.commit()
  }

  /**
   * Cross-references the catalogue with programs actually present on the
   * machine. Only confident, exact-name matches are recorded, and entries that
   * disappear from the system are cleared — SOURCE never guesses.
   */
  reconcile(installed: InstalledApp[]): LibrarySnapshot {
    const file = this.store.get()
    const installedByKey = new Map<string, InstalledApp>()
    for (const app of installed) {
      const key = normalise(app.name)
      if (key.length >= 3 && !installedByKey.has(key)) installedByKey.set(key, app)
    }

    for (const software of catalog.all()) {
      const keys = [normalise(software.name)]
      const repoName = software.repository?.fullName?.split('/')[1]
      if (repoName) keys.push(normalise(repoName))

      const match = keys.map((key) => installedByKey.get(key)).find((value): value is InstalledApp => Boolean(value))
      const entry = file.entries[software.id]

      if (match) {
        const target = entry ?? (file.entries[software.id] = emptyEntry(software.id))
        target.installedVersion = match.version
        target.installLocation = match.installLocation
        if (!target.installedAt) target.installedAt = new Date().toISOString()
      } else if (entry?.installedAt) {
        entry.installedAt = null
        entry.installedVersion = null
        entry.installLocation = null
      }
    }

    this.pruneEmpty()
    this.commit()
    return this.snapshot()
  }

  getEntry(id: string): LibraryEntry | null {
    return this.store.get().entries[id] ?? null
  }
}

export const library = new LibraryService()
