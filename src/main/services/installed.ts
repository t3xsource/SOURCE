import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { catalog } from './catalog'
import { library } from './library'
import type { InstalledApp, UpdateCheckResult } from '@shared/types'

const run = promisify(execFile)

interface RegistryRow {
  DisplayName?: string | null
  DisplayVersion?: string | null
  Publisher?: string | null
  InstallLocation?: string | null
  UninstallString?: string | null
  SystemComponent?: number | null
  PSPath?: string | null
}

const SCRIPT = [
  "$paths = @(",
  "  'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',",
  "  'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',",
  "  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'",
  ")",
  "$items = foreach ($p in $paths) {",
  "  Get-ItemProperty -Path $p -ErrorAction SilentlyContinue |",
  "    Where-Object { $_.DisplayName -and -not $_.SystemComponent } |",
  "    Select-Object DisplayName, DisplayVersion, Publisher, InstallLocation, UninstallString, PSPath",
  "}",
  "$items | ConvertTo-Json -Compress -Depth 3"
].join('; ')

/** Loose version comparison. Returns null when either side is not comparable. */
export function compareVersions(installed: string, latest: string): boolean | null {
  const parse = (value: string): number[] | null => {
    const cleaned = value.trim().replace(/^[vV]/, '')
    if (cleaned === '') return null
    const parts = cleaned.split(/[.\-_+]/)
    const numbers: number[] = []
    for (const part of parts) {
      const digits = part.match(/^\d+/)
      if (!digits) {
        if (numbers.length > 0) break
        return null
      }
      numbers.push(Number(digits[0]))
    }
    return numbers.length > 0 ? numbers : null
  }

  const a = parse(installed)
  const b = parse(latest)
  if (!a || !b) return null

  const length = Math.max(a.length, b.length)
  for (let index = 0; index < length; index += 1) {
    const left = a[index] ?? 0
    const right = b[index] ?? 0
    if (left < right) return true
    if (left > right) return false
  }
  return false
}

/**
 * Reads the operating system's own installed-software records so that SOURCE
 * can distinguish between "saved", "downloaded" and genuinely "installed".
 * Nothing here is inferred; entries come straight from the registry.
 */
export class InstalledService {
  private cache: InstalledApp[] = []
  private scannedAt: number | null = null

  async scan(force = false): Promise<InstalledApp[]> {
    if (!force && this.scannedAt && Date.now() - this.scannedAt < 5 * 60 * 1000) return this.cache
    if (process.platform !== 'win32') {
      this.cache = []
      this.scannedAt = Date.now()
      return this.cache
    }

    try {
      const { stdout } = await run(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT],
        { maxBuffer: 24 * 1024 * 1024, windowsHide: true }
      )
      const parsed = JSON.parse(stdout.trim() === '' ? '[]' : stdout) as RegistryRow | RegistryRow[]
      const rows = Array.isArray(parsed) ? parsed : [parsed]

      this.cache = rows
        .filter((row) => (row.DisplayName ?? '').trim().length > 0)
        .map((row) => ({
          name: (row.DisplayName ?? '').trim(),
          version: row.DisplayVersion ? row.DisplayVersion.trim() : null,
          publisher: row.Publisher ? row.Publisher.trim() : null,
          installLocation: row.InstallLocation ? row.InstallLocation.trim() : null,
          uninstallString: row.UninstallString ? row.UninstallString.trim() : null,
          hive: hiveFromPath(row.PSPath ?? null)
        }))
      this.scannedAt = Date.now()
      return this.cache
    } catch (error) {
      console.error('[installed] registry scan failed', error)
      this.cache = []
      this.scannedAt = Date.now()
      return this.cache
    }
  }

  /**
   * Compares installed versions against the newest release SOURCE could read.
   * When a version cannot be parsed the result is `outdated: null`, and the UI
   * must not claim the software is out of date.
   */
  async checkUpdates(): Promise<UpdateCheckResult[]> {
    const installed = await this.scan()
    library.reconcile(installed)

    const snapshot = library.snapshot()
    const targets = snapshot.entries
      .filter((entry) => entry.installedAt && entry.installedVersion)
      .slice(0, 40)

    const results: UpdateCheckResult[] = []
    const batchSize = 4

    for (let index = 0; index < targets.length; index += batchSize) {
      const batch = targets.slice(index, index + batchSize)
      const checked = await Promise.all(
        batch.map(async (entry) => {
          const software = await catalog.get(entry.softwareId)
          if (!software || !software.latestRelease) return null
          const installedVersion = entry.installedVersion as string
          const latestVersion = software.latestRelease.tag
          return {
            softwareId: software.id,
            name: software.name,
            installedVersion,
            latestVersion,
            outdated: compareVersions(installedVersion, latestVersion),
            releaseUrl: software.latestRelease.htmlUrl,
            publishedAt: software.latestRelease.publishedAt,
            publishedAssets: software.latestRelease.assets
          } satisfies UpdateCheckResult
        })
      )
      for (const result of checked) if (result) results.push(result)
    }

    return results
  }
}

function hiveFromPath(path: string | null): string {
  if (!path) return 'unknown'
  if (/HKEY_CURRENT_USER|HKCU/i.test(path)) return 'HKCU'
  if (/WOW6432Node/i.test(path)) return 'HKLM (32-bit)'
  if (/HKEY_LOCAL_MACHINE|HKLM/i.test(path)) return 'HKLM'
  return 'unknown'
}

export const installed = new InstalledService()
