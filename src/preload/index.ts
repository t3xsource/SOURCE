import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '@shared/ipc'
import type { IpcResult } from '@shared/types'
import type { SourceApi, Unsubscribe } from '@shared/api'

/**
 * Unwraps the { ok, data, error } envelope used across the IPC boundary so the
 * renderer can work with plain values and normal exceptions.
 */
async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const result = (await ipcRenderer.invoke(channel, ...args)) as IpcResult<T> | undefined
  if (!result || typeof result !== 'object' || typeof result.ok !== 'boolean') {
    throw new Error('SOURCE received an unexpected response from the application core.')
  }
  if (!result.ok) throw new Error(result.error ?? 'Something went wrong.')
  return result.data as T
}

function subscribe<T>(channel: string, listener: (payload: T) => void): Unsubscribe {
  const handler = (_event: Electron.IpcRendererEvent, payload: T): void => listener(payload)
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}

const api: SourceApi = {
  settings: {
    get: () => invoke(IPC.settingsGet),
    update: (patch) => invoke(IPC.settingsUpdate, patch),
    reset: () => invoke(IPC.settingsReset),
    onChanged: (listener) => subscribe(IPC.settingsChanged, listener)
  },

  secrets: {
    status: () => invoke(IPC.secretsStatus),
    setGithubToken: (token) => invoke(IPC.secretsSetGithubToken, token),
    setCloudKey: (providerId, key) => invoke(IPC.secretsSetCloudKey, providerId, key),
    clearCloudKey: (providerId) => invoke(IPC.secretsClearCloudKey, providerId)
  },

  catalog: {
    query: (query) => invoke(IPC.catalogQuery, query),
    get: (id) => invoke(IPC.catalogGet, id),
    releases: (id) => invoke(IPC.catalogReleases, id),
    home: () => invoke(IPC.catalogHome),
    trending: () => invoke(IPC.catalogTrending),
    collections: () => invoke(IPC.catalogCollections),
    categories: () => invoke(IPC.catalogCategories),
    refresh: () => invoke(IPC.catalogRefresh),
    status: () => invoke(IPC.catalogStatus),
    resolveUrl: (input) => invoke(IPC.catalogResolveUrl, input)
  },

  github: {
    search: (query, options) => invoke(IPC.githubSearch, query, options ?? {}),
    rateLimit: () => invoke(IPC.githubRateLimit)
  },

  ai: {
    status: () => invoke(IPC.aiStatus),
    ollamaStatus: () => invoke(IPC.aiOllamaStatus),
    ollamaCatalog: () => invoke(IPC.aiOllamaCatalog),
    ollamaPull: (model) => invoke(IPC.aiOllamaPull, model),
    ollamaDelete: (model) => invoke(IPC.aiOllamaDelete, model),
    ollamaStart: () => invoke(IPC.aiOllamaStart),
    cloudProviders: () => invoke(IPC.aiCloudProviders),
    test: () => invoke(IPC.aiTest),
    finderAsk: (request) => invoke(IPC.aiFinderAsk, request),
    finderCancel: () => invoke(IPC.aiFinderCancel),
    onOllamaPullProgress: (listener) => subscribe(IPC.aiOllamaPullProgress, listener),
    onFinderProgress: (listener) => subscribe(IPC.aiFinderProgress, listener)
  },

  downloads: {
    list: () => invoke(IPC.downloadsList),
    start: (request) => invoke(IPC.downloadsStart, request),
    pause: (id) => invoke(IPC.downloadsPause, id),
    resume: (id) => invoke(IPC.downloadsResume, id),
    cancel: (id) => invoke(IPC.downloadsCancel, id),
    remove: (id) => invoke(IPC.downloadsRemove, id),
    openFile: (id) => invoke(IPC.downloadsOpenFile, id),
    reveal: (id) => invoke(IPC.downloadsReveal, id),
    run: (id) => invoke(IPC.downloadsRun, id),
    clearCompleted: () => invoke(IPC.downloadsClearCompleted),
    diskInfo: () => invoke(IPC.downloadsDiskInfo),
    chooseDirectory: () => invoke(IPC.downloadsChooseDirectory),
    onChanged: (listener) => subscribe(IPC.downloadsChanged, listener)
  },

  library: {
    snapshot: () => invoke(IPC.librarySnapshot),
    toggleSaved: (id) => invoke(IPC.libraryToggleSaved, id),
    toggleFavorite: (id) => invoke(IPC.libraryToggleFavorite, id),
    recordView: (id) => invoke(IPC.libraryRecordView, id),
    clearRecentlyViewed: () => invoke(IPC.libraryClearRecentlyViewed),
    reconcile: () => invoke(IPC.libraryReconcile),
    onChanged: (listener) => subscribe(IPC.libraryChanged, listener)
  },

  installed: {
    scan: () => invoke(IPC.installedScan),
    checkUpdates: () => invoke(IPC.updatesCheck)
  },

  admin: {
    get: () => invoke(IPC.adminGet),
    setOverride: (id, override) => invoke(IPC.adminSetOverride, id, override),
    setFeaturedOrder: (order) => invoke(IPC.adminSetFeaturedOrder, order),
    onChanged: (listener) => subscribe(IPC.adminChanged, listener)
  },

  system: {
    appInfo: () => invoke(IPC.systemAppInfo),
    info: () => invoke(IPC.systemInfo),
    openExternal: (url) => invoke(IPC.systemOpenExternal, url),
    openPath: (path) => invoke(IPC.systemOpenPath, path),
    revealPath: (path) => invoke(IPC.systemRevealPath, path),
    shellRun: (path) => invoke(IPC.systemShellRun, path),
    diskInfo: () => invoke(IPC.systemDiskInfo),
    copy: (text) => invoke(IPC.systemCopy, text),
    checkAppUpdate: () => invoke(IPC.systemCheckAppUpdate)
  },

  window: {
    minimize: () => invoke(IPC.windowMinimize),
    toggleMaximize: () => invoke(IPC.windowToggleMaximize),
    close: () => invoke(IPC.windowClose),
    onStateChanged: (listener) => subscribe(IPC.windowState, listener),
    onNavigate: (listener) => subscribe('navigate', listener)
  }
}

contextBridge.exposeInMainWorld('source', api)
