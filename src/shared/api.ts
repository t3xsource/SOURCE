import type {
  AIConfig,
  AIStatus,
  AdminState,
  AppInfo,
  AppUpdateCheck,
  CatalogOverride,
  CatalogPage,
  CatalogQuery,
  CatalogStatus,
  CategoryCount,
  CloudProvider,
  CollectionView,
  DiskInfo,
  DownloadItem,
  DownloadRequest,
  FinderProgress,
  FinderRequest,
  FinderResult,
  GitHubRateLimit,
  HomeFeed,
  InstalledApp,
  Language,
  LibraryEntry,
  LibrarySnapshot,
  OllamaCatalogModel,
  OllamaPullProgress,
  OllamaStatus,
  ReleaseInfo,
  RepositoryInfo,
  SecretsStatus,
  Settings,
  Software,
  SystemInfo,
  UpdateCheckResult,
  WindowState
} from './types'

/** Removes the listener previously registered with an `on*` subscription. */
export type Unsubscribe = () => void

export interface ActionResult {
  ok: boolean
  error: string | null
}

/**
 * The complete surface the renderer is allowed to use. Everything here is
 * handled in the main process; the renderer never talks to the network or the
 * file system directly.
 */
export interface SourceApi {
  settings: {
    get(): Promise<Settings>
    update(patch: Record<string, unknown>): Promise<Settings>
    reset(): Promise<Settings>
    onChanged(listener: (settings: Settings) => void): Unsubscribe
  }

  secrets: {
    status(): Promise<SecretsStatus>
    setGithubToken(token: string | null): Promise<SecretsStatus>
    setCloudKey(providerId: string, key: string | null): Promise<SecretsStatus>
    clearCloudKey(providerId: string): Promise<SecretsStatus>
  }

  catalog: {
    query(query: CatalogQuery): Promise<CatalogPage>
    get(id: string): Promise<Software | null>
    releases(id: string): Promise<ReleaseInfo[]>
    home(): Promise<HomeFeed>
    trending(): Promise<CatalogPage>
    collections(): Promise<CollectionView[]>
    categories(): Promise<CategoryCount[]>
    refresh(): Promise<CatalogStatus>
    status(): Promise<CatalogStatus>
    resolveUrl(input: string): Promise<Software | null>
  }

  github: {
    search(query: string, options?: { perPage?: number; sort?: string }): Promise<RepositoryInfo[]>
    rateLimit(): Promise<GitHubRateLimit>
  }

  ai: {
    status(): Promise<AIStatus>
    ollamaStatus(): Promise<OllamaStatus>
    ollamaCatalog(): Promise<OllamaCatalogModel[]>
    ollamaPull(model: string): Promise<ActionResult>
    ollamaDelete(model: string): Promise<ActionResult>
    ollamaStart(): Promise<OllamaStatus>
    cloudProviders(): Promise<CloudProvider[]>
    test(): Promise<{ ok: boolean; message: string }>
    finderAsk(request: FinderRequest): Promise<FinderResult>
    /** Stops the Finder request in flight; resolves once the signal is sent. */
    finderCancel(): Promise<boolean>
    onOllamaPullProgress(listener: (progress: OllamaPullProgress) => void): Unsubscribe
    onFinderProgress(listener: (progress: FinderProgress) => void): Unsubscribe
  }

  downloads: {
    list(): Promise<DownloadItem[]>
    start(request: DownloadRequest): Promise<DownloadItem>
    pause(id: string): Promise<DownloadItem | null>
    resume(id: string): Promise<DownloadItem | null>
    cancel(id: string): Promise<DownloadItem | null>
    remove(id: string): Promise<boolean>
    openFile(id: string): Promise<ActionResult>
    reveal(id: string): Promise<boolean>
    run(id: string): Promise<ActionResult>
    clearCompleted(): Promise<boolean>
    diskInfo(): Promise<DiskInfo>
    chooseDirectory(): Promise<string>
    onChanged(listener: (items: DownloadItem[]) => void): Unsubscribe
  }

  library: {
    snapshot(): Promise<LibrarySnapshot>
    toggleSaved(id: string): Promise<LibraryEntry>
    toggleFavorite(id: string): Promise<LibraryEntry>
    recordView(id: string): Promise<boolean>
    clearRecentlyViewed(): Promise<boolean>
    reconcile(): Promise<LibrarySnapshot>
    onChanged(listener: (snapshot: LibrarySnapshot) => void): Unsubscribe
  }

  installed: {
    scan(): Promise<InstalledApp[]>
    checkUpdates(): Promise<UpdateCheckResult[]>
  }

  admin: {
    get(): Promise<AdminState>
    setOverride(id: string, override: Partial<CatalogOverride> | null): Promise<AdminState>
    setFeaturedOrder(order: string[]): Promise<AdminState>
    onChanged(listener: (state: AdminState) => void): Unsubscribe
  }

  system: {
    appInfo(): Promise<AppInfo>
    info(): Promise<SystemInfo>
    openExternal(url: string): Promise<boolean>
    openPath(path: string): Promise<boolean>
    revealPath(path: string): Promise<boolean>
    shellRun(path: string): Promise<boolean>
    diskInfo(): Promise<DiskInfo>
    copy(text: string): Promise<boolean>
    checkAppUpdate(): Promise<AppUpdateCheck>
  }

  window: {
    minimize(): Promise<boolean>
    toggleMaximize(): Promise<boolean>
    close(): Promise<boolean>
    onStateChanged(listener: (state: WindowState) => void): Unsubscribe
    onNavigate(listener: (section: string) => void): Unsubscribe
  }
}

/** Helper for the settings update call in the renderer. */
export type SettingsPatch = Partial<Pick<Settings, 'language' | 'appearance' | 'general' | 'downloads' | 'notifications' | 'security' | 'adminMode' | 'lastSection' | 'onboardingComplete'>> & {
  ai?: Partial<AIConfig>
  language?: Language
}

/** Re-exported so pages can reference them without importing from the main process. */
export type { ReleaseInfo }
