/**
 * Shared domain types for SOURCE.
 * Used by the main process, the preload bridge and the renderer.
 */

export type VerificationStatus = 'verified' | 'unverified' | 'flagged' | 'source'

/** The SOURCE repository lists itself under a status of its own. */
export const SOURCE_REPO = 't3xsource/SOURCE'

export type Platform = 'windows' | 'macos' | 'linux'

export type Language = 'en' | 'fr'

export type ThemeId = 'obsidian' | 'midnight' | 'graphite'

/** A single downloadable file attached to a release. */
export interface ReleaseAsset {
  name: string
  url: string
  sizeBytes: number
  downloadCount: number
  contentType: string
  platform: Platform | 'unknown'
  /** True when the asset looks like an installable Windows package. */
  installable: boolean
  /** Digest published by the release, e.g. `sha256:…`, when the host provides one. */
  digest: string | null
}

/** Real release metadata, only ever populated from live sources. */
export interface ReleaseInfo {
  tag: string
  name: string
  publishedAt: string | null
  htmlUrl: string
  prerelease: boolean
  body: string
  assets: ReleaseAsset[]
}

/** Provenance of a repository, shown so users can judge trust themselves. */
export interface RepositoryInfo {
  provider: 'github'
  host: string
  fullName: string
  url: string
  description: string
  homepage: string | null
  ownerAvatarUrl: string | null
  ownerType: 'User' | 'Organization'
  stars: number
  watchers: number
  forks: number
  openIssues: number
  language: string | null
  license: string | null
  topics: string[]
  defaultBranch: string
  createdAt: string | null
  pushedAt: string | null
  archived: boolean
  isFork: boolean
}

/** How SOURCE obtained the downloadable build. */
export type DistributionKind =
  | 'official-release'
  | 'official-website'
  | 'community-build'
  | 'package-manager'
  | 'source-only'

export interface Distribution {
  kind: DistributionKind
  /** URL the download button will open or fetch. */
  url: string
  label: string
  /** True when the build is not produced by the upstream project itself. */
  unofficial: boolean
  note: string | null
}

export interface Software {
  /** Stable identifier, e.g. `gh:microsoft/PowerToys`. */
  id: string
  name: string
  /** One-line summary. */
  tagline: string
  /** Longer description. Never invented; derived from real upstream text. */
  description: string
  developer: string
  categories: string[]
  tags: string[]
  /** Real icon when the upstream project exposes one, otherwise null. */
  iconUrl: string | null
  /** Highlight image for the featured area. Real URL only, never generated. */
  artworkUrl: string | null
  /** Secondary preview imagery, real URLs only. */
  screenshots: string[]
  website: string | null
  repository: RepositoryInfo | null
  platforms: Platform[]
  distribution: Distribution
  verification: VerificationStatus
  verificationNote: string | null
  lastCheckedAt: string | null
  latestRelease: ReleaseInfo | null
  /** Where this record came from. */
  origin: 'catalog' | 'github'
  /** Whether the upstream project is the original publisher. */
  official: boolean
}

export interface Category {
  id: string
  /** Suggested icon name from the icon set. */
  icon: string
  /** Accent colour used to tint the category cards. */
  color: string
}

export interface Collection {
  id: string
  /** Software ids, order matters. */
  items: string[]
  icon: string
}

/* ------------------------------------------------------------------ */
/* Catalog queries                                                     */
/* ------------------------------------------------------------------ */

export interface CatalogQuery {
  text?: string
  categories?: string[]
  platforms?: Platform[]
  verification?: VerificationStatus[]
  officialOnly?: boolean
  sort?: 'relevance' | 'stars' | 'updated' | 'name' | 'release'
  limit?: number
  offset?: number
}

export interface CatalogPage {
  items: Software[]
  total: number
  offset: number
  /** True when the results include unresolved/live-only entries. */
  liveMode: boolean
  /** Non-fatal problems worth surfacing (e.g. GitHub rate limit). */
  warnings: string[]
}

export interface GitHubRateLimit {
  limit: number
  remaining: number
  resetAt: string | null
  authenticated: boolean
}

export interface HomeSection {
  id: string
  items: Software[]
}

export interface HomeFeed {
  featured: Software[]
  sections: HomeSection[]
  warnings: string[]
  /** True when at least one section was built from live GitHub data. */
  live: boolean
}

export interface CollectionView {
  id: string
  icon: string
  items: Software[]
}

export interface CatalogStatus {
  seeded: number
  enriched: number
  discovered: number
  rateLimit: GitHubRateLimit
  cachePath: string
}

export interface OllamaPullProgress {
  model: string
  status: string
  completed: number
  total: number
  percent: number | null
}

export interface AppUpdateCheck {
  currentVersion: string
  available: boolean
  note: string
}

export interface CategoryCount {
  id: string
  count: number
  /** A few real artwork URLs from this category, used by the showcase cards. */
  samples: string[]
}

/* ------------------------------------------------------------------ */
/* Library                                                             */
/* ------------------------------------------------------------------ */

export interface LibraryEntry {
  softwareId: string
  saved: boolean
  favorite: boolean
  downloadedAt: string | null
  downloadedVersion: string | null
  installedAt: string | null
  installedVersion: string | null
  installLocation: string | null
  lastViewedAt: string | null
}

export interface LibrarySnapshot {
  entries: LibraryEntry[]
  recentlyViewed: string[]
}

/* ------------------------------------------------------------------ */
/* Downloads                                                           */
/* ------------------------------------------------------------------ */

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'completed'
  | 'error'
  | 'cancelled'

export interface DownloadItem {
  id: string
  softwareId: string
  softwareName: string
  /** Release tag the file belongs to, when known. */
  softwareVersion: string | null
  filename: string
  url: string
  destination: string
  totalBytes: number
  receivedBytes: number
  status: DownloadStatus
  error: string | null
  /** SHA-256 computed locally after the download completes. */
  sha256: string | null
  /** Digest published by the upstream release, when it provides one. */
  expectedSha256: string | null
  digestMatches: boolean | null
  startedAt: string | null
  completedAt: string | null
}

export interface DownloadRequest {
  softwareId: string
  softwareName: string
  softwareVersion?: string | null
  url: string
  filename: string
  expectedSha256?: string | null
}

/* ------------------------------------------------------------------ */
/* Installed software detection                                        */
/* ------------------------------------------------------------------ */

export interface InstalledApp {
  name: string
  version: string | null
  publisher: string | null
  installLocation: string | null
  uninstallString: string | null
  /** Registry hive the entry was read from. */
  hive: string
}

export interface UpdateCheckResult {
  softwareId: string
  name: string
  installedVersion: string
  latestVersion: string
  /** Semver-ish comparison result; null when either version is unparsable. */
  outdated: boolean | null
  releaseUrl: string | null
  publishedAt: string | null
  publishedAssets: ReleaseAsset[]
}

/* ------------------------------------------------------------------ */
/* AI                                                                  */
/* ------------------------------------------------------------------ */

export type AIProviderKind = 'none' | 'ollama' | 'cloud'

export interface OllamaModel {
  name: string
  sizeBytes: number
  parameterSize: string | null
  quantization: string | null
  family: string | null
  modifiedAt: string | null
}

export interface OllamaStatus {
  running: boolean
  baseUrl: string
  version: string | null
  models: OllamaModel[]
  error: string | null
}

export interface OllamaCatalogModel {
  name: string
  label: string
  /** Approximate download size in bytes, as published by the registry. */
  approxSizeBytes: number
  minRamGb: number
  description: string
  recommended: boolean
}

export interface CloudProvider {
  id: string
  label: string
  baseUrl: string
  defaultModel: string
  models: string[]
  keyUrl: string
}

export interface AIConfig {
  provider: AIProviderKind
  ollama: {
    baseUrl: string
    model: string | null
  }
  cloud: {
    providerId: string
    model: string
  }
}

export interface AIStatus {
  configured: boolean
  provider: AIProviderKind
  ready: boolean
  detail: string | null
  model: string | null
  cloudHasKey: boolean
}

export interface FinderMatch {
  softwareId: string
  reason: string
}

export interface FinderResult {
  /** Natural language answer, grounded strictly in the supplied candidates. */
  answer: string
  matches: FinderMatch[]
  /** Proposed alternatives the user may want to explore. */
  suggestions: string[]
  /** True when the answer came from the model, false when SOURCE ranked locally. */
  aiGenerated: boolean
  /** Candidate ids considered, so the UI can show what was searched. */
  considered: number
  /**
   * True when nothing in the pool genuinely answered the request: the matches
   * below are the closest available projects rather than real answers, and the
   * interface must say so instead of presenting them as a result.
   */
  weak: boolean
  /**
   * True when the user stopped the request before it finished. The interface
   * discards such a result instead of showing it as an answer.
   */
  cancelled?: boolean
  catalogEmptyNotice?: string | null
  /**
   * Set when a model was configured but could not be used for this answer
   * (missing key, Ollama stopped, unreadable reply…). The UI surfaces this so a
   * silent fall back to local ranking is never mistaken for the model working.
   */
  aiNotice?: string | null
}

export interface FinderRequest {
  question: string
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  /** Software id the user is currently comparing against, when applicable. */
  contextSoftwareId?: string | null
}

export interface FinderProgress {
  stage: 'catalog' | 'github' | 'model' | 'ranking' | 'done'
  detail: string | null
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export interface GeneralSettings {
  startOnBoot: boolean
  minimizeToTray: boolean
  launchMaximized: boolean
  restoreLastSection: boolean
}

export interface AppearanceSettings {
  theme: ThemeId
  reduceMotion: boolean
  compactMode: boolean
  showArtwork: boolean
}

export interface DownloadSettings {
  directory: string
  askWhereToSave: boolean
  maxConcurrent: number
}

export interface NotificationSettings {
  enabled: boolean
  updateChecks: boolean
  requestUpdates: boolean
}

export interface SecuritySettings {
  confirmUnverifiedDownloads: boolean
  warnOnFlagged: boolean
  showHashesByDefault: boolean
}

export interface Settings {
  schemaVersion: number
  onboardingComplete: boolean
  language: Language
  general: GeneralSettings
  appearance: AppearanceSettings
  downloads: DownloadSettings
  notifications: NotificationSettings
  security: SecuritySettings
  ai: AIConfig
  /** Local-only power-user surface for catalog moderation. */
  adminMode: boolean
  lastSection: string | null
}

export interface SecretsStatus {
  githubToken: boolean
  cloudApiKey: string | null
  /** False when the OS keychain is unavailable and secrets cannot be stored safely. */
  encryptionAvailable: boolean
}

/* ------------------------------------------------------------------ */
/* Admin / moderation                                                  */
/* ------------------------------------------------------------------ */

export interface CatalogOverride {
  id: string
  featured?: boolean
  hidden?: boolean
  verification?: VerificationStatus
  categories?: string[]
  tagline?: string
  description?: string
}

export interface AdminState {
  overrides: Record<string, CatalogOverride>
  featuredOrder: string[]
  hiddenCategories: string[]
}

/* ------------------------------------------------------------------ */
/* System                                                              */
/* ------------------------------------------------------------------ */

export interface DiskInfo {
  path: string
  freeBytes: number
  totalBytes: number
}

export interface AppInfo {
  name: string
  version: string
  electron: string
  chrome: string
  node: string
  platform: string
  arch: string
  userDataPath: string
  locale: string
}

export interface SystemInfo {
  os: string
  osVersion: string
  cpuModel: string
  cpuCores: number
  totalRamBytes: number
  arch: string
}

export interface WindowState {
  maximized: boolean
  fullScreen: boolean
  focused: boolean
}

/* ------------------------------------------------------------------ */
/* IPC envelope                                                        */
/* ------------------------------------------------------------------ */

export interface IpcResult<T> {
  ok: boolean
  data: T | null
  error: string | null
}
