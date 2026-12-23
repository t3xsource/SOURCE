import { EventEmitter } from 'node:events'
import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, statSync, unlinkSync } from 'node:fs'
import { statfs } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { Readable } from 'node:stream'
import { shell } from 'electron'
import { JsonStore } from '../storage/json-store'
import { settingsService } from './settings'
import { library } from './library'
import type { DiskInfo, DownloadItem, DownloadRequest } from '@shared/types'

interface DownloadStoreFile {
  schemaVersion: number
  items: DownloadItem[]
}

const storeDefaults: DownloadStoreFile = {
  schemaVersion: 1,
  items: []
}

interface ActiveDownload {
  controller: AbortController
  hash: ReturnType<typeof createHash>
  stream: ReturnType<typeof createWriteStream> | null
}

const MAX_HISTORY = 60

/**
 * Download manager.
 *
 * Files are streamed to disk with live progress, hashed incrementally with
 * SHA-256 and never launched automatically — running an installer always
 * requires an explicit action from the user.
 */
export class DownloadService extends EventEmitter {
  private readonly store: JsonStore<DownloadStoreFile>
  private readonly active = new Map<string, ActiveDownload>()
  private readonly lastEmit = new Map<string, number>()

  constructor() {
    super()
    this.store = new JsonStore<DownloadStoreFile>('downloads.json', storeDefaults)
    // Any item left mid-flight by a previous session is not actually running.
    for (const item of this.store.get().items) {
      if (item.status === 'downloading' || item.status === 'queued' || item.status === 'verifying') {
        item.status = 'error'
        item.error = 'Interrupted when SOURCE closed.'
      }
    }
    this.store.flush()
  }

  list(): DownloadItem[] {
    return [...this.store.get().items]
  }

  /** Persists any pending changes; called during application shutdown. */
  flush(): void {
    this.store.flush()
  }

  private commit(): void {
    const file = this.store.get()
    const items = [...file.items].sort((a, b) => {
      const time = (entry: DownloadItem): number =>
        new Date(entry.startedAt ?? entry.completedAt ?? 0).getTime()
      return time(b) - time(a)
    })
    if (items.length > MAX_HISTORY) items.length = MAX_HISTORY
    this.store.set({ ...file, items })
  }

  private find(id: string): DownloadItem | undefined {
    return this.store.get().items.find((item) => item.id === id)
  }

  private patch(id: string, patch: Partial<DownloadItem>, throttled = false): void {
    const item = this.find(id)
    if (!item) return
    Object.assign(item, patch)
    this.commit()
    if (!throttled) this.notify()
  }

  private notify(): void {
    this.emit('changed', this.list())
  }

  private notifyThrottled(id: string): void {
    const now = Date.now()
    if ((this.lastEmit.get(id) ?? 0) + 500 > now) return
    this.lastEmit.set(id, now)
    this.notify()
  }

  private targetDirectory(): string {
    const directory = settingsService.get().downloads.directory
    mkdirSync(directory, { recursive: true })
    return directory
  }

  /** Ensures a filename is safe and does not overwrite an unrelated existing file. */
  private uniquePath(directory: string, filename: string): string {
    const safe = basename(filename).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_') || 'download.bin'
    let candidate = join(directory, safe)
    if (!existsSync(candidate)) return candidate
    const dot = safe.lastIndexOf('.')
    const stem = dot > 0 ? safe.slice(0, dot) : safe
    const ext = dot > 0 ? safe.slice(dot) : ''
    let counter = 1
    while (existsSync(candidate)) {
      candidate = join(directory, `${stem} (${counter})${ext}`)
      counter += 1
    }
    return candidate
  }

  async start(request: DownloadRequest): Promise<DownloadItem> {
    const directory = this.targetDirectory()
    const destination = this.uniquePath(directory, request.filename)
    const expected =
      request.expectedSha256 && /^[a-f0-9]{64}$/i.test(request.expectedSha256.replace(/^sha256:/i, ''))
        ? request.expectedSha256.replace(/^sha256:/i, '').toLowerCase()
        : null

    const item: DownloadItem = {
      id: `dl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      softwareId: request.softwareId,
      softwareName: request.softwareName,
      softwareVersion: request.softwareVersion ?? null,
      filename: basename(destination),
      url: request.url,
      destination,
      totalBytes: 0,
      receivedBytes: 0,
      status: 'queued',
      error: null,
      sha256: null,
      expectedSha256: expected,
      digestMatches: null,
      startedAt: new Date().toISOString(),
      completedAt: null
    }

    const file = this.store.get()
    this.store.set({ ...file, items: [item, ...file.items] })
    this.notify()

    void this.perform(item.id, false)
    return item
  }

  private async perform(id: string, resume: boolean): Promise<void> {
    const item = this.find(id)
    if (!item) return

    const controller = new AbortController()
    const hash = createHash('sha256')
    const record: ActiveDownload = { controller, hash, stream: null }
    this.active.set(id, record)

    const startingAt = resume ? item.receivedBytes : 0
    this.patch(id, { status: 'downloading', error: null, totalBytes: item.totalBytes })

    try {
      const headers: Record<string, string> = { 'user-agent': 'SOURCE-Desktop' }
      if (startingAt > 0) headers.range = `bytes=${startingAt}-`

      const response = await fetch(item.url, { headers, redirect: 'follow', signal: controller.signal })

      if (resume && response.status !== 206) {
        // The server ignored the range request; restart cleanly.
        this.active.delete(id)
        await this.perform(id, false)
        return
      }

      if (!response.ok && response.status !== 206) {
        throw new Error(`The server responded with status ${response.status}.`)
      }
      if (!response.body) throw new Error('The server returned an empty response.')

      const contentLength = Number(response.headers.get('content-length') ?? 0)
      const total = response.status === 206 ? startingAt + contentLength : contentLength

      const stream = createWriteStream(item.destination, { flags: startingAt > 0 ? 'a' : 'w' })
      record.stream = stream

      let received = startingAt
      const source = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0])

      for await (const chunk of source) {
        if (controller.signal.aborted) break
        const buffer = chunk as Buffer
        received += buffer.length
        hash.update(buffer)
        if (!stream.write(buffer)) {
          await new Promise<void>((resolve) => stream.once('drain', () => resolve()))
        }
        this.patch(id, { receivedBytes: received, totalBytes: total }, true)
        this.notifyThrottled(id)
      }

      await new Promise<void>((resolve, reject) => {
        stream.end(() => resolve())
        stream.on('error', reject)
      })

      if (controller.signal.aborted) {
        this.active.delete(id)
        return
      }

      this.patch(id, { status: 'verifying', receivedBytes: received })
      const digest = hash.digest('hex')
      const matches = item.expectedSha256 ? digest === item.expectedSha256 : null

      this.patch(id, {
        status: 'completed',
        sha256: digest,
        digestMatches: matches,
        receivedBytes: received,
        totalBytes: total || received,
        completedAt: new Date().toISOString()
      })
      library.markDownloaded(item.softwareId, item.softwareVersion)
    } catch (error) {
      const aborted = controller.signal.aborted
      if (aborted) {
        // Pause and cancel both abort; the status was already set by the caller.
        if (this.find(id)?.status === 'downloading') {
          this.patch(id, { status: 'paused' })
        }
      } else {
        this.patch(id, {
          status: 'error',
          error: error instanceof Error ? error.message : 'The download failed.'
        })
      }
    } finally {
      this.active.delete(id)
      this.notify()
    }
  }

  pause(id: string): DownloadItem | null {
    const item = this.find(id)
    if (!item || item.status !== 'downloading') return item ?? null
    this.active.get(id)?.controller.abort()
    this.patch(id, { status: 'paused' })
    return this.find(id) ?? null
  }

  resume(id: string): DownloadItem | null {
    const item = this.find(id)
    if (!item || (item.status !== 'paused' && item.status !== 'error')) return item ?? null
    if (!existsSync(item.destination)) item.receivedBytes = 0
    void this.perform(id, item.receivedBytes > 0)
    return this.find(id) ?? null
  }

  cancel(id: string): DownloadItem | null {
    const item = this.find(id)
    if (!item) return null
    this.active.get(id)?.controller.abort()
    if (existsSync(item.destination) && item.status !== 'completed') {
      try {
        unlinkSync(item.destination)
      } catch {
        /* best effort */
      }
    }
    this.patch(id, { status: 'cancelled', error: null })
    return this.find(id) ?? null
  }

  remove(id: string): void {
    const item = this.find(id)
    if (!item) return
    if (this.active.has(id)) this.cancel(id)
    const file = this.store.get()
    this.store.set({ ...file, items: file.items.filter((entry) => entry.id !== id) })
    this.notify()
  }

  clearCompleted(): void {
    const file = this.store.get()
    this.store.set({
      ...file,
      items: file.items.filter((entry) => entry.status !== 'completed' && entry.status !== 'cancelled')
    })
    this.notify()
  }

  async openFile(id: string): Promise<{ ok: boolean; error: string | null }> {
    const item = this.find(id)
    if (!item) return { ok: false, error: 'That download no longer exists.' }
    if (!existsSync(item.destination)) return { ok: false, error: 'The file is no longer on disk.' }
    const error = await shell.openPath(item.destination)
    return { ok: error === '', error: error || null }
  }

  reveal(id: string): void {
    const item = this.find(id)
    if (item && existsSync(item.destination)) shell.showItemInFolder(item.destination)
  }

  /** Launches the downloaded file. Only ever called after an explicit user action. */
  async run(id: string): Promise<{ ok: boolean; error: string | null }> {
    const item = this.find(id)
    if (!item) return { ok: false, error: 'That download no longer exists.' }
    if (item.status !== 'completed') return { ok: false, error: 'Finish the download before opening it.' }
    if (!existsSync(item.destination)) return { ok: false, error: 'The file is no longer on disk.' }
    const error = await shell.openPath(item.destination)
    return { ok: error === '', error: error || null }
  }

  async diskInfo(): Promise<DiskInfo> {
    const path = settingsService.get().downloads.directory
    try {
      const stats = await statfs(path)
      return {
        path,
        freeBytes: Number(stats.bavail) * Number(stats.bsize),
        totalBytes: Number(stats.blocks) * Number(stats.bsize)
      }
    } catch {
      return { path, freeBytes: 0, totalBytes: 0 }
    }
  }

  /** Size of a completed download on disk, used by the Library view. */
  fileSize(id: string): number {
    const item = this.find(id)
    if (!item || !existsSync(item.destination)) return 0
    try {
      return statSync(item.destination).size
    } catch {
      return 0
    }
  }
}

export const downloads = new DownloadService()
