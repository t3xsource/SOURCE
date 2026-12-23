import seedData from '../data/catalog.seed.json'
import { github, GitHubError, extractExcerpt } from './github'
import { JsonStore } from '../storage/json-store'
import { secretStore } from '../storage/secrets'
import { COLLECTIONS } from '@shared/categories'
import { SOURCE_REPO } from '@shared/types'
import type {
  AdminState,
  CatalogPage,
  CatalogQuery,
  CatalogStatus,
  CategoryCount,
  CollectionView,
  Distribution,
  HomeFeed,
  HomeSection,
  Platform,
  ReleaseInfo,
  RepositoryInfo,
  Software,
  VerificationStatus
} from '@shared/types'

/* ------------------------------------------------------------------ */
/* Seed shape                                                          */
/* ------------------------------------------------------------------ */

interface SeedDistribution {
  kind: Distribution['kind']
  label: string
  url: string
  unofficial?: boolean
  note?: string | null
}

interface SeedEntry {
  fullName: string
  name: string
  developer: string
  tagline: string
  description: string
  categories: string[]
  tags: string[]
  platforms: Platform[]
  license: string
  official: boolean
  verification: VerificationStatus
  website: string | null
  distribution: SeedDistribution
  collections?: string[]
}

interface CatalogCacheFile {
  schemaVersion: number
  /** Repository metadata fetched from GitHub, keyed by owner/repo. */
  repos: Record<string, RepositoryInfo>
  /** Latest release metadata, keyed by owner/repo. */
  releases: Record<string, ReleaseInfo>
  /** README-derived full descriptions, keyed by owner/repo. */
  descriptions: Record<string, string>
  /** README-derived screenshot URLs, keyed by owner/repo. */
  screenshots: Record<string, string[]>
  /** Repositories discovered through live search, newest first. */
  discovered: string[]
  fetchedAt: Record<string, string>
}

const cacheDefaults: CatalogCacheFile = {
  schemaVersion: 1,
  repos: {},
  releases: {},
  descriptions: {},
  screenshots: {},
  discovered: [],
  fetchedAt: {}
}

const adminDefaults: AdminState = {
  overrides: {},
  featuredOrder: [],
  hiddenCategories: []
}

/* ------------------------------------------------------------------ */
/* Classification                                                      */
/* ------------------------------------------------------------------ */

const CATEGORY_KEYWORDS: Array<[string, string[]]> = [
  ['ai-ml', ['llm', 'machine-learning', 'deep-learning', 'neural', 'diffusion', 'stable-diffusion', 'gpt', 'transformer', 'artificial-intelligence', 'computer-vision', 'inference', 'ollama', 'whisper', 'local-ai']],
  ['video-audio', ['video-editor', 'video', 'audio', 'media-player', 'ffmpeg', 'streaming', 'subtitle', 'music', 'podcast', 'encoder', 'transcod']],
  ['design-graphics', ['design', 'graphics', 'vector', 'svg', 'illustration', '3d', 'cad', 'render', 'drawing', 'paint']],
  ['photography', ['photography', 'photo', 'camera', 'raw', 'image-editor', 'image-viewer', 'screenshot', 'image-processing']],
  ['development', ['ide', 'editor', 'compiler', 'programming', 'developer-tools', 'sdk', 'framework', 'debugger', 'git', 'terminal', 'api-client', 'database', 'linter']],
  ['file-management', ['file-manager', 'archive', 'compression', 'zip', 'backup', 'storage', 'filesystem', 'file-transfer']],
  ['internet-networking', ['network', 'vpn', 'proxy', 'websocket', 'dns', 'packet', 'bittorrent', 'torrent', 'browser', 'ssh', 'ftp']],
  ['security-privacy', ['security', 'privacy', 'encryption', 'password', 'firewall', 'antivirus', 'authentication', 'cryptography', 'penetration', 'malware']],
  ['gaming', ['game', 'gaming', 'emulator', 'game-engine', 'minecraft', 'launcher']],
  ['communication', ['chat', 'messaging', 'video-conference', 'voip', 'email', 'matrix', 'slack', 'discord', 'webrtc']],
  ['education', ['education', 'learning', 'flashcard', 'study', 'research', 'academic', 'reference-manager', 'astronomy', 'science']],
  ['pc-optimization', ['cleaner', 'optimizer', 'debloat', 'tweak', 'performance', 'benchmark', 'uninstaller', 'registry']],
  ['system-utilities', ['utility', 'utilities', 'monitoring', 'task-manager', 'hardware', 'burner', 'portable']],
  ['customization', ['theme', 'themes', 'customization', 'widget', 'wallpaper', 'desktop-environment', 'shell', 'ricing']],
  ['productivity', ['productivity', 'notes', 'note-taking', 'todo', 'task-management', 'office', 'markdown', 'wiki', 'pdf', 'calendar', 'project-management']]
]

/** Derives categories from real repository signals (topics, description, language). */
function classifyRepo(repo: RepositoryInfo): string[] {
  const scores = new Map<string, number>()
  const haystack = [repo.topics.join(' '), repo.description, repo.language ?? '', repo.fullName]
    .join(' ')
    .toLowerCase()

  for (const [category, keywords] of CATEGORY_KEYWORDS) {
    let score = 0
    for (const keyword of keywords) {
      if (repo.topics.some((topic) => topic.includes(keyword))) score += 3
      else if (haystack.includes(keyword)) score += 1
    }
    if (score > 0) scores.set(category, score)
  }

  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  return ranked.length > 0 ? ranked.slice(0, 3) : ['other']
}

const WINDOWS_TOPICS = ['windows', 'win32', 'windows-10', 'windows-11', 'win64', 'uwp', 'windows-desktop']

/** Infers supported platforms only from explicit, real signals. */
function inferPlatforms(repo: RepositoryInfo, release: ReleaseInfo | null): Platform[] {
  const platforms = new Set<Platform>()

  for (const topic of repo.topics) {
    if (WINDOWS_TOPICS.includes(topic)) platforms.add('windows')
    if (topic === 'macos' || topic === 'osx') platforms.add('macos')
    if (topic === 'linux' || topic === 'linux-desktop') platforms.add('linux')
  }

  for (const asset of release?.assets ?? []) {
    if (asset.platform !== 'unknown') platforms.add(asset.platform)
  }

  if (platforms.size === 0 && repo.homepage) {
    const url = repo.homepage.toLowerCase()
    if (url.includes('windows')) platforms.add('windows')
  }

  return [...platforms]
}

/* ------------------------------------------------------------------ */
/* Software construction                                               */
/* ------------------------------------------------------------------ */

/** Real, publicly served GitHub avatar for an owner — no API call required. */
function ownerAvatar(owner: string): string {
  return `https://github.com/${owner}.png?size=96`
}

/** Real GitHub social-preview banner generated per repository — no API call required. */
function repoBanner(fullName: string): string {
  return `https://opengraph.githubassets.com/1/${fullName}`
}

function seedSoftware(entry: SeedEntry): Software {
  const owner = entry.fullName.split('/')[0] ?? entry.fullName
  return {
    id: `gh:${entry.fullName}`,
    name: entry.name,
    tagline: entry.tagline,
    description: entry.description,
    developer: entry.developer,
    categories: entry.categories,
    tags: entry.tags,
    iconUrl: ownerAvatar(owner),
    artworkUrl: repoBanner(entry.fullName),
    screenshots: [],
    website: entry.website,
    repository: null,
    platforms: entry.platforms,
    distribution: {
      kind: entry.distribution.kind,
      url: entry.distribution.url,
      label: entry.distribution.label,
      unofficial: entry.distribution.unofficial ?? false,
      note: entry.distribution.note ?? null
    },
    verification: entry.fullName === SOURCE_REPO ? 'source' : entry.verification,
    verificationNote: null,
    lastCheckedAt: null,
    latestRelease: null,
    origin: 'catalog',
    official: entry.official
  }
}

function repoSoftware(repo: RepositoryInfo, cache: CatalogCacheFile, seed?: SeedEntry): Software {
  const release = cache.releases[repo.fullName] ?? null
  const derivedDescription = cache.descriptions[repo.fullName] ?? null
  const screenshots = cache.screenshots[repo.fullName] ?? []
  const platforms = seed && seed.platforms.length > 0 ? seed.platforms : inferPlatforms(repo, release)

  return {
    id: `gh:${repo.fullName}`,
    name: seed?.name ?? repo.fullName.split('/')[1] ?? repo.fullName,
    tagline: seed?.tagline ?? (repo.description || 'No description provided by the project.'),
    description: seed?.description ?? derivedDescription ?? repo.description ?? '',
    developer: seed?.developer ?? repo.fullName.split('/')[0] ?? repo.fullName,
    categories: seed && seed.categories.length > 0 ? seed.categories : classifyRepo(repo),
    tags: seed?.tags ?? repo.topics.slice(0, 8),
    iconUrl: repo.ownerAvatarUrl ?? ownerAvatar(repo.fullName.split('/')[0] ?? repo.fullName),
    artworkUrl: repoBanner(repo.fullName),
    screenshots,
    website: repo.homepage ?? seed?.website ?? null,
    repository: repo,
    platforms,
    distribution: seed
      ? {
          kind: seed.distribution.kind,
          url: seed.distribution.url,
          label: seed.distribution.label,
          unofficial: seed.distribution.unofficial ?? false,
          note: seed.distribution.note ?? null
        }
      : {
          kind: 'official-release',
          url: `${repo.url}/releases/latest`,
          label: 'GitHub Releases',
          unofficial: false,
          note: null
        },
    verification: repo.fullName === SOURCE_REPO ? 'source' : (seed?.verification ?? 'unverified'),
    verificationNote: seed
      ? null
      : 'Discovered through live GitHub search. Provenance has not been individually reviewed yet.',
    lastCheckedAt: cache.fetchedAt[repo.fullName] ?? null,
    latestRelease: release,
    origin: seed ? 'catalog' : 'github',
    official: seed?.official ?? true
  }
}

/* ------------------------------------------------------------------ */
/* README parsing                                                      */
/* ------------------------------------------------------------------ */

const BADGE_PATTERN =
  /shields\.io|badgen?\.net|badge\.svg|travis-ci|circleci|codecov|coveralls|appveyor|jitpack|opencollective|discord\.gg|gitpod|netlify\.app|vercel\.app|visitor-badge/i

function absolutise(url: string, fullName: string, branch: string): string | null {
  const trimmed = url.trim()
  if (trimmed === '') return null
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (trimmed.startsWith('data:')) return null
  const clean = trimmed.replace(/^\.\//, '').replace(/^\//, '')
  return `https://raw.githubusercontent.com/${fullName}/${branch}/${clean}`
}

/** Extracts genuine screenshots referenced by the project's own README. */
export function extractReadmeImages(markdown: string, fullName: string, branch: string, limit = 4): string[] {
  const found: string[] = []

  for (const match of markdown.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const url = absolutise(match[1], fullName, branch)
    if (url && !BADGE_PATTERN.test(url)) found.push(url)
  }

  for (const match of markdown.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) {
    const url = absolutise(match[1], fullName, branch)
    if (url && !BADGE_PATTERN.test(url)) found.push(url)
  }

  const byName = new Map<string, string>()
  for (const url of found) {
    const key = url.split('/').pop()?.toLowerCase() ?? url
    if (!byName.has(key)) byName.set(key, url)
  }

  return [...byName.values()].slice(0, limit)
}

/* ------------------------------------------------------------------ */
/* Live row definitions                                                */
/* ------------------------------------------------------------------ */

export interface LiveRowDefinition {
  id: string
  query: string
  sort: 'stars' | 'updated' | 'best-match'
  ttlMs: number
}

const DAY = 24 * 60 * 60 * 1000

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * DAY).toISOString().slice(0, 10)
}

function liveRowDefinitions(): LiveRowDefinition[] {
  return [
    { id: 'popular', query: 'stars:>12000 fork:false archived:false', sort: 'stars', ttlMs: 30 * 60 * 1000 },
    { id: 'trending', query: `stars:>400 pushed:>${isoDaysAgo(21)} fork:false archived:false`, sort: 'stars', ttlMs: 20 * 60 * 1000 },
    { id: 'new-releases', query: `pushed:>${isoDaysAgo(7)} stars:>250 fork:false archived:false`, sort: 'updated', ttlMs: 15 * 60 * 1000 }
  ]
}

/* ------------------------------------------------------------------ */
/* Catalog service                                                     */
/* ------------------------------------------------------------------ */

class CatalogService {
  private readonly cache: JsonStore<CatalogCacheFile>
  private readonly admin: JsonStore<AdminState>
  private readonly seed: SeedEntry[]
  private readonly byFullNameLower = new Map<string, SeedEntry>()
  private readonly liveCache = new Map<string, { items: string[]; expiresAt: number }>()
  private warnings: string[] = []

  constructor() {
    this.seed = (seedData as { entries: SeedEntry[] }).entries
    for (const entry of this.seed) this.byFullNameLower.set(entry.fullName.toLowerCase(), entry)
    this.cache = new JsonStore<CatalogCacheFile>('catalog-cache.json', cacheDefaults)
    this.admin = new JsonStore<AdminState>('admin-state.json', adminDefaults)
  }

  /* ---------------- internal helpers ---------------- */

  private seedEntry(fullName: string): SeedEntry | undefined {
    return this.byFullNameLower.get(fullName.toLowerCase())
  }

  private cacheFile(): CatalogCacheFile {
    return this.cache.get()
  }

  private commit(): void {
    this.cache.flush()
  }

  private persistRepo(
    repo: RepositoryInfo,
    release: ReleaseInfo | null,
    description: string | null,
    screenshots: string[]
  ): void {
    const file = this.cacheFile()
    file.repos[repo.fullName] = repo
    if (release) file.releases[repo.fullName] = release
    if (description) file.descriptions[repo.fullName] = description
    if (screenshots.length > 0) file.screenshots[repo.fullName] = screenshots
    file.fetchedAt[repo.fullName] = new Date().toISOString()
    this.commit()
  }

  private recordDiscovered(fullName: string): void {
    const file = this.cacheFile()
    const filtered = file.discovered.filter((name) => name !== fullName)
    file.discovered = [fullName, ...filtered].slice(0, 400)
  }

  /** Applies administrator overrides, returning null when an entry is hidden. */
  private applyOverride(software: Software): Software | null {
    const override = this.admin.get().overrides[software.id]
    if (!override) return software
    if (override.hidden) return null
    return {
      ...software,
      tagline: override.tagline ?? software.tagline,
      description: override.description ?? software.description,
      categories: override.categories ?? software.categories,
      verification: override.verification ?? software.verification
    }
  }

  private softwareForFullName(fullName: string): Software | null {
    const file = this.cacheFile()
    const repo = file.repos[fullName]
    const seed = this.seedEntry(fullName)
    const base = repo ? repoSoftware(repo, file, seed) : seed ? seedSoftware(seed) : null
    return base ? this.applyOverride(base) : null
  }

  private localIndex(): Software[] {
    const file = this.cacheFile()
    const names = new Set<string>()
    for (const entry of this.seed) names.add(entry.fullName)
    for (const name of file.discovered) names.add(name)
    for (const name of Object.keys(file.repos)) names.add(name)

    const items: Software[] = []
    for (const name of names) {
      const software = this.softwareForFullName(name)
      if (software) items.push(software)
    }
    return items
  }

  private itemsFromFullNames(names: string[]): Software[] {
    const items: Software[] = []
    for (const name of names) {
      const software = this.softwareForFullName(name)
      if (software) items.push(software)
    }
    return items
  }

  private noteWarning(message: string): void {
    if (!this.warnings.includes(message)) this.warnings.push(message)
  }

  takeWarnings(): string[] {
    const copy = [...this.warnings]
    this.warnings = []
    return copy
  }

  /* ---------------- enrichment ---------------- */

  /**
   * Fetches real repository, release and README data for a single project and
   * stores it in the cache. Never invents values; a failure simply leaves the
   * entry with the information already available locally.
   */
  async enrich(fullName: string, force = false): Promise<Software | null> {
    const file = this.cacheFile()
    const existing = file.repos[fullName]
    const fetchedAt = file.fetchedAt[fullName]
    const fresh = fetchedAt ? Date.now() - new Date(fetchedAt).getTime() < 6 * 60 * 60 * 1000 : false
    if (existing && fresh && !force) return this.softwareForFullName(fullName)

    try {
      const [repo, release] = await Promise.all([github.getRepo(fullName), github.getLatestReleaseOrNull(fullName)])

      let description = file.descriptions[fullName] ?? null
      let screenshots = file.screenshots[fullName] ?? []
      const seed = this.seedEntry(fullName)

      if (!seed || screenshots.length === 0) {
        const readme = await github.getReadmeText(fullName)
        if (readme) {
          description = description ?? extractExcerpt(readme)
          if (screenshots.length === 0) {
            screenshots = extractReadmeImages(readme, fullName, repo.defaultBranch)
          }
        }
      }

      this.persistRepo(repo, release, description, screenshots)
      return this.softwareForFullName(fullName)
    } catch (error) {
      if (error instanceof GitHubError && error.kind === 'rate-limit') this.noteWarning(error.message)
      else if (error instanceof GitHubError && error.kind === 'network') {
        this.noteWarning('GitHub is currently unreachable. Showing locally available information.')
      }
      return this.softwareForFullName(fullName)
    }
  }

  /* ---------------- live rows ---------------- */

  private async runLiveRow(row: LiveRowDefinition): Promise<string[]> {
    const cached = this.liveCache.get(row.id)
    if (cached && cached.expiresAt > Date.now()) return cached.items

    try {
      const repos = await github.searchRepos(row.query, { perPage: 32, sort: row.sort })
      const file = this.cacheFile()
      for (const repo of repos) {
        file.repos[repo.fullName] = repo
        if (!this.seedEntry(repo.fullName)) this.recordDiscovered(repo.fullName)
      }
      this.commit()
      this.liveCache.set(row.id, { items: repos.map((repo) => repo.fullName), expiresAt: Date.now() + row.ttlMs })
      return repos.map((repo) => repo.fullName)
    } catch (error) {
      if (error instanceof GitHubError && error.kind === 'rate-limit') this.noteWarning(error.message)
      else if (error instanceof GitHubError && error.kind === 'network') {
        this.noteWarning('Live GitHub discovery is unavailable. Showing the built-in catalogue instead.')
      } else {
        this.noteWarning('Part of the live GitHub discovery data could not be loaded.')
      }
      return []
    }
  }

  /* ---------------- editorial selections ---------------- */

  /** Deterministic daily rotation so the homepage feels alive without inventing data. */
  private rotate<T>(items: T[], count: number, salt = 0): T[] {
    if (items.length === 0) return []
    const day = Math.floor(Date.now() / DAY) + salt
    const offset = day % items.length
    return [...items.slice(offset), ...items.slice(0, offset)].slice(0, count)
  }

  private featuredNames(): string[] {
    const order = this.admin.get().featuredOrder
    if (order.length > 0) {
      const valid = order.filter((name) => this.byFullNameLower.has(name.toLowerCase()))
      if (valid.length > 0) return valid.slice(0, 5)
    }

    const preferred = [
      'microsoft/PowerToys',
      'files-community/Files',
      'obsproject/obs-studio',
      'KDE/krita',
      'blender/blender',
      'ollama/ollama',
      'ShareX/ShareX',
      'videolan/vlc'
    ].filter((name) => this.byFullNameLower.has(name.toLowerCase()))

    const pool = preferred.length >= 3 ? preferred : this.seed.map((entry) => entry.fullName)
    return this.rotate(pool, 5)
  }

  private recentlyAddedNames(): string[] {
    return this.seed
      .map((entry) => entry.fullName)
      .slice()
      .reverse()
      .slice(0, 24)
  }

  private recommendedNames(): string[] {
    return this.rotate(
      this.seed.map((entry) => entry.fullName),
      24,
      3
    )
  }

  /* ---------------- public API ---------------- */

  async home(): Promise<HomeFeed> {
    const [trending, newReleases, popular] = liveRowDefinitions()

    const sections: HomeSection[] = []

    const trendingNames = await this.runLiveRow(trending)
    if (trendingNames.length > 0) sections.push({ id: 'trending', items: this.itemsFromFullNames(trendingNames) })

    const releaseNames = await this.runLiveRow(newReleases)
    if (releaseNames.length > 0) sections.push({ id: 'new-releases', items: this.itemsFromFullNames(releaseNames) })

    const popularNames = await this.runLiveRow(popular)
    if (popularNames.length > 0) sections.push({ id: 'popular', items: this.itemsFromFullNames(popularNames) })

    sections.push({ id: 'recently-added', items: this.itemsFromFullNames(this.recentlyAddedNames()) })
    sections.push({ id: 'recommended', items: this.itemsFromFullNames(this.recommendedNames()) })

    return {
      featured: this.itemsFromFullNames(this.featuredNames()),
      sections,
      warnings: this.takeWarnings(),
      live: trendingNames.length + releaseNames.length + popularNames.length > 0
    }
  }

  async trending(): Promise<CatalogPage> {
    const [popular, trending] = liveRowDefinitions()
    const primary = await this.runLiveRow(trending)
    const secondary = await this.runLiveRow(popular)

    const seen = new Set<string>()
    const items: Software[] = []
    for (const name of [...primary, ...secondary]) {
      if (seen.has(name)) continue
      seen.add(name)
      const software = this.softwareForFullName(name)
      if (software) items.push(software)
    }

    if (items.length === 0) {
      // Offline fallback: the most established projects from the curated catalogue.
      const fallback = this.seed
        .filter((entry) => entry.verification === 'verified')
        .map((entry) => entry.fullName)
      return {
        items: this.itemsFromFullNames(fallback).slice(0, 30),
        total: fallback.length,
        offset: 0,
        liveMode: false,
        warnings: this.takeWarnings()
      }
    }

    return { items, total: items.length, offset: 0, liveMode: true, warnings: this.takeWarnings() }
  }

  async query(query: CatalogQuery): Promise<CatalogPage> {
    const text = (query.text ?? '').trim()
    const warnings = this.takeWarnings()
    let liveMode = false
    let pool = this.localIndex()
    let discovered: string[] = []

    if (text.length >= 3) {
      // With a token configured, every search goes to GitHub itself instead of
      // the pre-loaded catalogue. Without one, the catalogue is used first and
      // GitHub is only consulted when it has nothing convincing to offer.
      const authed = Boolean(secretStore.getGithubToken())
      if (authed || this.scoreLocally(pool, text).length < 6) {
        discovered = await this.searchGitHub(text, authed ? 40 : 20)
        if (discovered.length > 0) {
          liveMode = true
          pool = authed ? this.itemsFromFullNames(discovered) : this.localIndex()
        }
        warnings.push(...this.takeWarnings())
      }
    }

    let items = this.applyFilters(pool, query)

    if (text.length > 0) {
      const lowered = text.toLowerCase()
      const fromGithub = new Set(discovered)
      items = items.filter(
        (software) =>
          this.matchesText(software, lowered) || fromGithub.has(software.repository?.fullName ?? '')
      )
      items.sort((a, b) => this.relevance(b, lowered) - this.relevance(a, lowered))
    }

    if (text.length === 0 || (query.sort && query.sort !== 'relevance')) {
      items = this.sortItems(items, query.sort ?? 'name')
    }

    const total = items.length
    const offset = query.offset ?? 0
    const limit = query.limit ?? 60
    return { items: items.slice(offset, offset + limit), total, offset, liveMode, warnings }
  }

  private async searchGitHub(text: string, perPage = 20): Promise<string[]> {
    const isSlug = /^[^\s/]+\/[^\s/]+$/.test(text)
    const query = isSlug
      ? `repo:${text}`
      : `"${text}" in:name,description,readme stars:>60 fork:false archived:false`
    return this.runGitHubSearch(query, perPage)
  }

  /**
   * Live GitHub search driven by keywords instead of a verbatim phrase. Used by
   * AI Finder, where the input is a sentence rather than a search term.
   *
   * The caller supplies several wordings of the same request — normally a
   * translated version and a narrowed one — because GitHub treats every word of
   * a query as required, so a single phrasing regularly misses repositories the
   * others reach. Returns an empty list unless a token is configured, so it can
   * never silently replace the catalogue with anonymous, rate-limited results.
   */
  async searchLive(queries: string[], limit = 24): Promise<Software[]> {
    if (!secretStore.getGithubToken()) return []
    const terms = [...new Set(queries.map((query) => query.trim()).filter((query) => query.length > 2))].slice(
      0,
      3
    )
    if (terms.length === 0) return []

    const names: string[] = []
    for (const query of terms) {
      const found = await this.runGitHubSearch(
        `${query} in:name,description,readme stars:>40 fork:false archived:false`,
        limit
      )
      for (const name of found) if (!names.includes(name)) names.push(name)
    }

    return this.itemsFromFullNames(names)
  }

  private async runGitHubSearch(query: string, perPage: number): Promise<string[]> {
    try {
      const repos = await github.searchRepos(query, { perPage })
      const file = this.cacheFile()
      for (const repo of repos) {
        file.repos[repo.fullName] = repo
        if (!this.seedEntry(repo.fullName)) this.recordDiscovered(repo.fullName)
      }
      this.commit()
      return repos.map((repo) => repo.fullName)
    } catch (error) {
      if (error instanceof GitHubError && error.kind === 'rate-limit') this.noteWarning(error.message)
      else if (error instanceof GitHubError && error.kind === 'network') {
        this.noteWarning('GitHub search is unavailable. Results come from the built-in catalogue only.')
      }
      return []
    }
  }

  private scoreLocally(items: Software[], text: string): Software[] {
    const lowered = text.toLowerCase()
    return items.filter((software) => this.matchesText(software, lowered))
  }

  private matchesText(software: Software, lowered: string): boolean {
    const haystack = [
      software.name,
      software.tagline,
      software.description,
      software.developer,
      software.tags.join(' '),
      software.categories.join(' '),
      software.repository?.fullName ?? '',
      software.repository?.topics.join(' ') ?? ''
    ]
      .join(' ')
      .toLowerCase()

    return lowered
      .split(/\s+/)
      .filter((token) => token.length > 1)
      .every((token) => haystack.includes(token))
  }

  private relevance(software: Software, lowered: string): number {
    let score = 0
    const name = software.name.toLowerCase()
    if (name === lowered) score += 120
    if (name.startsWith(lowered)) score += 60
    if (name.includes(lowered)) score += 30
    if (software.tagline.toLowerCase().includes(lowered)) score += 14
    if (software.tags.some((tag) => tag.includes(lowered))) score += 8
    if (software.verification === 'verified') score += 4
    if (software.origin === 'catalog') score += 3
    score += (Math.min(software.repository?.stars ?? 0, 100000) / 100000) * 10
    return score
  }

  private applyFilters(items: Software[], query: CatalogQuery): Software[] {
    let result = items

    if (query.categories && query.categories.length > 0) {
      const wanted = new Set(query.categories)
      result = result.filter((software) => software.categories.some((category) => wanted.has(category)))
    }

    if (query.platforms && query.platforms.length > 0) {
      const wanted = new Set(query.platforms)
      result = result.filter((software) => software.platforms.some((platform) => wanted.has(platform)))
    }

    if (query.verification && query.verification.length > 0) {
      const wanted = new Set(query.verification)
      result = result.filter((software) => wanted.has(software.verification))
    }

    if (query.officialOnly) result = result.filter((software) => software.official)

    return result
  }

  private sortItems(items: Software[], sort: NonNullable<CatalogQuery['sort']>): Software[] {
    const copy = [...items]
    switch (sort) {
      case 'stars':
        return copy.sort((a, b) => (b.repository?.stars ?? -1) - (a.repository?.stars ?? -1))
      case 'updated': {
        const time = (software: Software): number =>
          software.repository?.pushedAt ? new Date(software.repository.pushedAt).getTime() : 0
        return copy.sort((a, b) => time(b) - time(a))
      }
      case 'release': {
        const time = (software: Software): number =>
          software.latestRelease?.publishedAt ? new Date(software.latestRelease.publishedAt).getTime() : 0
        return copy.sort((a, b) => time(b) - time(a))
      }
      case 'name':
        return copy.sort((a, b) => a.name.localeCompare(b.name))
      case 'relevance':
      default:
        return copy
    }
  }

  /** Full record for the detail page, enriched from GitHub when possible. */
  async get(id: string): Promise<Software | null> {
    const fullName = id.startsWith('gh:') ? id.slice(3) : id
    return this.enrich(fullName)
  }

  /** Resolves a pasted GitHub URL or owner/repo pair into a catalog record. */
  async resolveUrl(input: string): Promise<Software | null> {
    const trimmed = input.trim()
    const match = trimmed.match(/github\.com\/([^/\s]+)\/([^/\s#?]+)/i)
    const fullName = match ? `${match[1]}/${match[2].replace(/\.git$/, '')}` : trimmed
    if (!/^[^/\s]+\/[^\s/]+$/.test(fullName)) return null

    const software = await this.enrich(fullName, true)
    if (!software) return null
    if (!this.seedEntry(fullName)) {
      this.recordDiscovered(fullName)
      this.commit()
    }
    return software
  }

  async collections(): Promise<CollectionView[]> {
    const views = COLLECTIONS.map((collection) => ({
      id: collection.id as string,
      icon: collection.icon,
      items: this.itemsFromFullNames(
        this.seed.filter((entry) => entry.collections?.includes(collection.id)).map((entry) => entry.fullName)
      )
    }))
    return views.filter((collection) => collection.items.length > 0)
  }

  async collectionItems(id: string): Promise<Software[]> {
    const essentiallyHidden = new Set(this.admin.get().hiddenCategories)
    void essentiallyHidden
    return this.itemsFromFullNames(
      this.seed.filter((entry) => entry.collections?.includes(id)).map((entry) => entry.fullName)
    )
  }

  categoryCounts(items: Software[]): CategoryCount[] {
    const hidden = new Set(this.admin.get().hiddenCategories)
    const counts = new Map<string, number>()
    const samples = new Map<string, string[]>()
    for (const software of items) {
      const art = software.artworkUrl ?? software.screenshots[0] ?? null
      for (const category of software.categories) {
        if (hidden.has(category)) continue
        counts.set(category, (counts.get(category) ?? 0) + 1)
        if (art) {
          const list = samples.get(category) ?? []
          if (list.length < 3 && !list.includes(art)) list.push(art)
          samples.set(category, list)
        }
      }
    }
    return [...counts.entries()]
      .map(([id, count]) => ({ id, count, samples: samples.get(id) ?? [] }))
      .sort((a, b) => b.count - a.count)
  }

  /** All published versions of a project, newest first, for the version picker. */
  async releases(id: string): Promise<ReleaseInfo[]> {
    const fullName = id.startsWith('gh:') ? id.slice(3) : id
    const releases = await github.getReleases(fullName, 15)
    if (releases.length > 0) return releases
    const latest = this.cacheFile().releases[fullName]
    return latest ? [latest] : []
  }

  all(): Software[] {
    return this.localIndex()
  }

  /* ---------------- admin ---------------- */

  adminState(): AdminState {
    return this.admin.get()
  }

  setOverride(id: string, override: Partial<AdminState['overrides'][string]> | null): AdminState {
    const state = this.admin.get()
    if (override === null) delete state.overrides[id]
    else state.overrides[id] = { ...state.overrides[id], ...override, id }
    this.admin.flush()
    return this.admin.get()
  }

  setFeaturedOrder(order: string[]): AdminState {
    this.admin.patch({ featuredOrder: order })
    this.admin.flush()
    return this.admin.get()
  }

  setHiddenCategories(categories: string[]): AdminState {
    this.admin.patch({ hiddenCategories: categories })
    this.admin.flush()
    return this.admin.get()
  }

  /** Registers an extra project into the local catalogue. */
  async addListing(fullName: string): Promise<Software | null> {
    const software = await this.enrich(fullName, true)
    if (!software) return null
    this.recordDiscovered(fullName)
    this.commit()
    return software
  }

  status(): CatalogStatus {
    const file = this.cacheFile()
    return {
      seeded: this.seed.length,
      enriched: Object.keys(file.repos).length,
      discovered: file.discovered.length,
      rateLimit: github.getRateLimit(),
      cachePath: this.cache.path
    }
  }

  async refresh(): Promise<CatalogStatus> {
    this.liveCache.clear()
    github.clearCache()
    const file = this.cacheFile()
    file.discovered = []
    this.commit()
    await this.home()
    return this.status()
  }
}

export const catalog = new CatalogService()
