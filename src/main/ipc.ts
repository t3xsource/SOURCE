import { BrowserWindow, app, clipboard, dialog, ipcMain, shell } from 'electron'
import { arch, cpus, platform, release, totalmem } from 'node:os'
import { IPC } from '@shared/ipc'
import { settingsService } from './services/settings'
import { secretStore } from './storage/secrets'
import { github } from './services/github'
import { catalog } from './services/catalog'
import { aiService, cloudProviders } from './services/ai'
import { downloads } from './services/downloads'
import { library } from './services/library'
import { installed } from './services/installed'
import type {
  AdminState,
  AppInfo,
  CatalogOverride,
  CatalogQuery,
  DownloadRequest,
  FinderRequest,
  IpcResult,
  SystemInfo
} from '@shared/types'

type WindowGetter = () => BrowserWindow | null

let getWindow: WindowGetter = () => null

function ok<T>(data: T): IpcResult<T> {
  return { ok: true, data, error: null }
}

function fail<T>(error: unknown): IpcResult<T> {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : 'Something went wrong.'
  return { ok: false, data: null, error: message }
}

/** Broadcasts an event to every open window. */
export function broadcast(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send(channel, payload)
  }
}

function handle<T>(channel: string, fn: (...args: never[]) => T | Promise<T>): void {
  ipcMain.handle(channel, async (_event, ...args: unknown[]) => {
    try {
      return ok(await (fn as (...inner: unknown[]) => T | Promise<T>)(...args))
    } catch (error) {
      console.error(`[ipc] ${channel} failed`, error)
      return fail<T>(error)
    }
  })
}

function applyLoginItem(startOnBoot: boolean): void {
  try {
    app.setLoginItemSettings({ openAtLogin: startOnBoot, args: [] })
  } catch (error) {
    console.error('[ipc] unable to update login item', error)
  }
}

function isSafeExternal(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function registerIpc(windowGetter: WindowGetter): void {
  getWindow = windowGetter

  /* ---------------- settings ---------------- */

  handle(IPC.settingsGet, () => settingsService.get())
  handle(IPC.settingsUpdate, (patch: Record<string, unknown>) => {
    const next = settingsService.update(patch ?? {})
    if (patch && 'general' in patch) applyLoginItem(next.general.startOnBoot)
    return next
  })
  handle(IPC.settingsReset, () => {
    const next = settingsService.reset()
    applyLoginItem(next.general.startOnBoot)
    return next
  })

  /* ---------------- secrets ---------------- */

  handle(IPC.secretsStatus, () => secretStore.getStatus())
  handle(IPC.secretsSetGithubToken, (token: string | null) => {
    const status = secretStore.setGithubToken(token)
    github.clearCache()
    return status
  })
  handle(IPC.secretsSetCloudKey, (providerId: string, key: string | null) => secretStore.setCloudKey(providerId, key))
  handle(IPC.secretsClearCloudKey, (providerId: string) => secretStore.setCloudKey(providerId, null))

  /* ---------------- catalog ---------------- */

  handle(IPC.catalogQuery, (query: CatalogQuery) => catalog.query(query ?? {}))
  handle(IPC.catalogGet, (id: string) => catalog.get(id))
  handle(IPC.catalogReleases, (id: string) => catalog.releases(id))
  handle(IPC.catalogHome, () => catalog.home())
  handle(IPC.catalogCollections, () => catalog.collections())
  handle(IPC.catalogCategories, () => catalog.categoryCounts(catalog.all()))
  handle(IPC.catalogTrending, () => catalog.trending())
  handle(IPC.catalogRefresh, () => catalog.refresh())
  handle(IPC.catalogStatus, () => catalog.status())
  handle(IPC.catalogResolveUrl, (input: string) => catalog.resolveUrl(input ?? ''))

  /* ---------------- github ---------------- */

  handle(IPC.githubSearch, (query: string, options: { perPage?: number; sort?: string } = {}) =>
    github.searchRepos(query, options)
  )
  handle(IPC.githubRateLimit, () => github.getRateLimit())

  /* ---------------- ai ---------------- */

  handle(IPC.aiStatus, () => aiService.status())
  handle(IPC.aiOllamaStatus, () => aiService.ollamaStatus())
  handle(IPC.aiOllamaCatalog, () => aiService.ollamaCatalog())
  handle(IPC.aiOllamaPull, (model: string) => aiService.ollamaPull(model))
  handle(IPC.aiOllamaDelete, (model: string) => aiService.ollamaDelete(model))
  handle(IPC.aiOllamaStart, () => aiService.ollamaStart())
  handle(IPC.aiCloudProviders, () => cloudProviders())
  handle(IPC.aiTest, () => aiService.test())
  handle(IPC.aiFinderAsk, (request: FinderRequest) => aiService.finderAsk(request))
  handle(IPC.aiFinderCancel, () => {
    aiService.cancelFinder()
    return true
  })

  /* ---------------- downloads ---------------- */

  handle(IPC.downloadsList, () => downloads.list())
  handle(IPC.downloadsStart, (request: DownloadRequest) => downloads.start(request))
  handle(IPC.downloadsPause, (id: string) => downloads.pause(id))
  handle(IPC.downloadsResume, (id: string) => downloads.resume(id))
  handle(IPC.downloadsCancel, (id: string) => downloads.cancel(id))
  handle(IPC.downloadsRemove, (id: string) => {
    downloads.remove(id)
    return true
  })
  handle(IPC.downloadsOpenFile, (id: string) => downloads.openFile(id))
  handle(IPC.downloadsReveal, (id: string) => {
    downloads.reveal(id)
    return true
  })
  handle(IPC.downloadsRun, (id: string) => downloads.run(id))
  handle(IPC.downloadsClearCompleted, () => {
    downloads.clearCompleted()
    return true
  })
  handle(IPC.downloadsDiskInfo, () => downloads.diskInfo())
  handle(IPC.downloadsChooseDirectory, async () => {
    const window = getWindow()
    const result = window
      ? await dialog.showOpenDialog(window, {
          title: 'Choose a download folder',
          properties: ['openDirectory', 'createDirectory']
        })
      : await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] })
    if (result.canceled || result.filePaths.length === 0) {
      return settingsService.get().downloads.directory
    }
    const directory = result.filePaths[0]
    settingsService.update({ downloads: { ...settingsService.get().downloads, directory } })
    return directory
  })

  /* ---------------- library ---------------- */

  handle(IPC.librarySnapshot, () => library.snapshot())
  handle(IPC.libraryToggleSaved, (id: string) => library.toggleSaved(id))
  handle(IPC.libraryToggleFavorite, (id: string) => library.toggleFavorite(id))
  handle(IPC.libraryRecordView, (id: string) => {
    library.recordView(id)
    return true
  })
  handle(IPC.libraryClearRecentlyViewed, () => {
    library.clearRecentlyViewed()
    return true
  })
  handle(IPC.libraryReconcile, async () => {
    const apps = await installed.scan(true)
    return library.reconcile(apps)
  })

  /* ---------------- installed + updates ---------------- */

  handle(IPC.installedScan, () => installed.scan(true))
  handle(IPC.updatesCheck, () => installed.checkUpdates())

  /* ---------------- admin ---------------- */

  handle(IPC.adminGet, () => catalog.adminState())
  handle(IPC.adminSetOverride, (id: string, override: Partial<CatalogOverride> | null) => {
    const state: AdminState = catalog.setOverride(id, override)
    broadcast(IPC.adminChanged, state)
    return state
  })
  handle(IPC.adminSetFeaturedOrder, (order: string[]) => {
    const state = catalog.setFeaturedOrder(order ?? [])
    broadcast(IPC.adminChanged, state)
    return state
  })

  /* ---------------- system ---------------- */

  handle(IPC.systemAppInfo, (): AppInfo => {
    return {
      name: app.getName(),
      version: app.getVersion(),
      electron: process.versions.electron ?? '',
      chrome: process.versions.chrome ?? '',
      node: process.versions.node ?? '',
      platform: process.platform,
      arch: process.arch,
      userDataPath: app.getPath('userData'),
      locale: app.getLocale()
    }
  })

  handle(IPC.systemInfo, (): SystemInfo => {
    const cpuList = cpus()
    return {
      os: platform(),
      osVersion: release(),
      cpuModel: cpuList[0]?.model?.trim() ?? 'Unknown processor',
      cpuCores: cpuList.length,
      totalRamBytes: totalmem(),
      arch: arch()
    }
  })

  handle(IPC.systemOpenExternal, async (url: string) => {
    if (!isSafeExternal(url)) throw new Error('That link cannot be opened from SOURCE.')
    await shell.openExternal(url)
    return true
  })

  handle(IPC.systemOpenPath, async (path: string) => {
    const error = await shell.openPath(path)
    if (error) throw new Error(error)
    return true
  })

  handle(IPC.systemRevealPath, (path: string) => {
    shell.showItemInFolder(path)
    return true
  })

  handle(IPC.systemShellRun, async (path: string) => {
    const error = await shell.openPath(path)
    if (error) throw new Error(error)
    return true
  })

  handle(IPC.systemDiskInfo, () => downloads.diskInfo())
  handle(IPC.systemCopy, (text: string) => {
    clipboard.writeText(text ?? '')
    return true
  })
  handle(IPC.systemCheckAppUpdate, () => {
    return {
      currentVersion: app.getVersion(),
      available: false,
      note: 'SOURCE has no update server yet, so update checks are informational only.'
    }
  })

  /* ---------------- window ---------------- */

  handle(IPC.windowMinimize, () => {
    getWindow()?.minimize()
    return true
  })
  handle(IPC.windowToggleMaximize, () => {
    const window = getWindow()
    if (!window) return false
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
    return window.isMaximized()
  })
  handle(IPC.windowClose, () => {
    getWindow()?.close()
    return true
  })

  /* ---------------- service event forwarding ---------------- */

  settingsService.on('changed', (settings) => {
    broadcast(IPC.settingsChanged, settings)
    applyLoginItem(settings.general.startOnBoot)
  })
  downloads.on('changed', (items) => broadcast(IPC.downloadsChanged, items))
  library.on('changed', (snapshot) => broadcast(IPC.libraryChanged, snapshot))
  aiService.on('ollama-pull-progress', (payload) => broadcast(IPC.aiOllamaPullProgress, payload))
  aiService.on('finder-progress', (payload) => broadcast(IPC.aiFinderProgress, payload))

  applyLoginItem(settingsService.get().general.startOnBoot)
}
