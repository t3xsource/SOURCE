import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/**
 * Minimal persistent JSON store.
 *
 * Writes are atomic (write to a temporary file, then rename) and debounced so
 * that rapid updates from the UI do not hammer the disk. Corrupt or missing
 * files fall back to the supplied defaults rather than crashing the app.
 */
export class JsonStore<T extends object> {
  private readonly file: string
  private data: T
  private timer: NodeJS.Timeout | null = null

  constructor(filename: string, private readonly defaults: T) {
    this.file = join(app.getPath('userData'), filename)
    this.data = this.load()
  }

  private load(): T {
    try {
      if (existsSync(this.file)) {
        const raw = readFileSync(this.file, 'utf8')
        const parsed = JSON.parse(raw) as Partial<T>
        return deepMerge(structuredClone(this.defaults), parsed)
      }
    } catch (error) {
      console.error(`[store] unable to read ${this.file}`, error)
      this.backupCorrupt()
    }
    return structuredClone(this.defaults)
  }

  private backupCorrupt(): void {
    try {
      if (existsSync(this.file)) {
        renameSync(this.file, `${this.file}.corrupt-${Date.now()}`)
      }
    } catch {
      /* best effort */
    }
  }

  get path(): string {
    return this.file
  }

  get(): T {
    return this.data
  }

  set(value: T): T {
    this.data = value
    this.scheduleFlush()
    return this.data
  }

  /** Shallow merge of top-level keys, deep-merging nested plain objects. */
  patch(partial: Record<string, unknown>): T {
    this.data = deepMerge(this.data, partial)
    this.scheduleFlush()
    return this.data
  }

  reset(): T {
    this.data = structuredClone(this.defaults)
    this.scheduleFlush()
    return this.data
  }

  private scheduleFlush(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.flush(), 180)
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      const temp = `${this.file}.tmp`
      writeFileSync(temp, JSON.stringify(this.data, null, 2), 'utf8')
      renameSync(temp, this.file)
    } catch (error) {
      console.error(`[store] unable to write ${this.file}`, error)
    }
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function deepMerge<T>(base: T, override: unknown): T {
  if (!isPlainObject(override)) return base
  if (!isPlainObject(base)) return override as T

  const result: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(override)) {
    if (value === undefined) continue
    const current = result[key]
    result[key] = isPlainObject(value) && isPlainObject(current) ? deepMerge(current, value) : value
  }
  return result as T
}
