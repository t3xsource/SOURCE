/** Channel names shared between the main process and the preload bridge. */
export const IPC = {
  // settings
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  settingsReset: 'settings:reset',
  settingsChanged: 'settings:changed',

  // secrets
  secretsStatus: 'secrets:status',
  secretsSetGithubToken: 'secrets:set-github-token',
  secretsSetCloudKey: 'secrets:set-cloud-key',
  secretsClearCloudKey: 'secrets:clear-cloud-key',

  // catalog
  catalogQuery: 'catalog:query',
  catalogGet: 'catalog:get',
  catalogReleases: 'catalog:releases',
  catalogHome: 'catalog:home',
  catalogCollections: 'catalog:collections',
  catalogCategories: 'catalog:categories',
  catalogTrending: 'catalog:trending',
  catalogRefresh: 'catalog:refresh',
  catalogStatus: 'catalog:status',
  catalogResolveUrl: 'catalog:resolve-url',

  // github
  githubSearch: 'github:search',
  githubRateLimit: 'github:rate-limit',

  // ai
  aiStatus: 'ai:status',
  aiOllamaStatus: 'ai:ollama-status',
  aiOllamaCatalog: 'ai:ollama-catalog',
  aiOllamaPull: 'ai:ollama-pull',
  aiOllamaPullProgress: 'ai:ollama-pull-progress',
  aiOllamaDelete: 'ai:ollama-delete',
  aiOllamaStart: 'ai:ollama-start',
  aiCloudProviders: 'ai:cloud-providers',
  aiTest: 'ai:test',
  aiFinderAsk: 'ai:finder-ask',
  aiFinderCancel: 'ai:finder-cancel',
  aiFinderProgress: 'ai:finder-progress',

  // downloads
  downloadsList: 'downloads:list',
  downloadsStart: 'downloads:start',
  downloadsPause: 'downloads:pause',
  downloadsResume: 'downloads:resume',
  downloadsCancel: 'downloads:cancel',
  downloadsRemove: 'downloads:remove',
  downloadsOpenFile: 'downloads:open-file',
  downloadsReveal: 'downloads:reveal',
  downloadsRun: 'downloads:run',
  downloadsClearCompleted: 'downloads:clear-completed',
  downloadsChanged: 'downloads:changed',
  downloadsDiskInfo: 'downloads:disk-info',
  downloadsChooseDirectory: 'downloads:choose-directory',

  // library
  librarySnapshot: 'library:snapshot',
  libraryToggleSaved: 'library:toggle-saved',
  libraryToggleFavorite: 'library:toggle-favorite',
  libraryRecordView: 'library:record-view',
  libraryClearRecentlyViewed: 'library:clear-recently-viewed',
  libraryReconcile: 'library:reconcile',
  libraryChanged: 'library:changed',

  // installed apps + updates
  installedScan: 'installed:scan',
  updatesCheck: 'updates:check',

  // admin
  adminGet: 'admin:get',
  adminSetOverride: 'admin:set-override',
  adminSetFeaturedOrder: 'admin:set-featured-order',
  adminChanged: 'admin:changed',

  // system
  systemAppInfo: 'system:app-info',
  systemInfo: 'system:info',
  systemOpenExternal: 'system:open-external',
  systemOpenPath: 'system:open-path',
  systemRevealPath: 'system:reveal-path',
  systemShellRun: 'system:shell-run',
  systemDiskInfo: 'system:disk-info',
  systemCopy: 'system:copy',
  systemCheckAppUpdate: 'system:check-app-update',

  // window
  windowMinimize: 'window:minimize',
  windowToggleMaximize: 'window:toggle-maximize',
  windowClose: 'window:close',
  windowState: 'window:state-changed'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]
