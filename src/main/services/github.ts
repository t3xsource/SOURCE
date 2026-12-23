import { secretStore } from '../storage/secrets'
import type { GitHubRateLimit, Platform, ReleaseAsset, ReleaseInfo, RepositoryInfo } from '@shared/types'

const API = 'https://api.github.com'

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly kind: 'rate-limit' | 'not-found' | 'auth' | 'network' | 'unknown'
  ) {
    super(message)
    this.name = 'GitHubError'
  }
}

interface CacheEntry {
  value: unknown
  expiresAt: number
}

interface GitHubApiRepo {
  full_name: string
  name: string
  html_url: string
  description: string | null
  homepage: string | null
  owner: { login: string; avatar_url: string; type: 'User' | 'Organization' }
  stargazers_count: number
  subscribers_count: number
  forks_count: number
  open_issues_count: number
  language: string | null
  license: { spdx_id: string | null; name: string } | null
  topics?: string[]
  default_branch: string
  created_at: string
  pushed_at: string
  archived: boolean
  fork: boolean
  has_wiki?: boolean
  size?: number
}

interface GitHubApiRelease {
  tag_name: string
  name: string | null
  published_at: string | null
  html_url: string
  prerelease: boolean
  draft: boolean
  body: string | null
  assets: Array<{
    name: string
    browser_download_url: string
    size: number
    download_count: number
    content_type: string
    digest?: string | null
  }>
}

const WINDOWS_HINTS = ['.exe', '.msi', '.msix', '.appx', 'win32', 'win64', 'windows', 'win-x64', 'setup', 'installer']
const MAC_HINTS = ['.dmg', '.pkg', 'macos', 'darwin', 'osx', 'mac-', 'mac_']
const LINUX_HINTS = ['.appimage', '.deb', '.rpm', '.snap', '.flatpak', 'linux', 'x86_64-linux']

export function detectPlatform(filename: string): Platform | 'unknown' {
  const lower = filename.toLowerCase()
  if (WINDOWS_HINTS.some((hint) => lower.includes(hint))) return 'windows'
  if (MAC_HINTS.some((hint) => lower.includes(hint))) return 'macos'
  if (LINUX_HINTS.some((hint) => lower.includes(hint))) return 'linux'
  return 'unknown'
}

function isWindowsInstallable(filename: string): boolean {
  const lower = filename.toLowerCase()
  return lower.endsWith('.exe') || lower.endsWith('.msi') || lower.endsWith('.msix') || lower.endsWith('.appx')
}

class GitHubClient {
  private cache = new Map<string, CacheEntry>()
  private rateLimit: GitHubRateLimit = {
    limit: 60,
    remaining: 60,
    resetAt: null,
    authenticated: false
  }
  private etagCache = new Map<string, { etag: string; value: unknown }>()

  getRateLimit(): GitHubRateLimit {
    return { ...this.rateLimit, authenticated: Boolean(secretStore.getGithubToken()) }
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'SOURCE-Desktop'
    }
    const token = secretStore.getGithubToken()
    if (token) headers.authorization = `Bearer ${token}`
    return headers
  }

  private readRateLimit(response: Response): void {
    const limit = response.headers.get('x-ratelimit-limit')
    const remaining = response.headers.get('x-ratelimit-remaining')
    const reset = response.headers.get('x-ratelimit-reset')
    this.rateLimit = {
      limit: limit ? Number(limit) : this.rateLimit.limit,
      remaining: remaining ? Number(remaining) : this.rateLimit.remaining,
      resetAt: reset ? new Date(Number(reset) * 1000).toISOString() : this.rateLimit.resetAt,
      authenticated: Boolean(secretStore.getGithubToken())
    }
  }

  /** Performs a cached, conditional GET against the GitHub REST API. */
  async request<T>(path: string, ttlMs = 10 * 60 * 1000): Promise<T> {
    const cached = this.cache.get(path)
    if (cached && cached.expiresAt > Date.now()) return cached.value as T

    let response: Response
    try {
      const headers = this.headers()
      const known = this.etagCache.get(path)
      if (known) headers['if-none-match'] = known.etag
      response = await fetch(`${API}${path}`, { headers })
    } catch (error) {
      throw new GitHubError(
        `GitHub is unreachable. ${error instanceof Error ? error.message : ''}`.trim(),
        0,
        'network'
      )
    }

    this.readRateLimit(response)

    if (response.status === 304) {
      const known = this.etagCache.get(path)
      if (known) {
        this.cache.set(path, { value: known.value, expiresAt: Date.now() + ttlMs })
        return known.value as T
      }
    }

    if (response.status === 403 || response.status === 429) {
      const body = await response.text().catch(() => '')
      const rateLimited = this.rateLimit.remaining === 0 || /rate limit/i.test(body)
      throw new GitHubError(
        rateLimited
          ? 'GitHub API rate limit reached. Add a personal access token in Settings to raise the limit.'
          : 'GitHub refused the request.',
        response.status,
        rateLimited ? 'rate-limit' : 'unknown'
      )
    }

    if (response.status === 401) {
      throw new GitHubError('The stored GitHub token was rejected. Check it in Settings.', 401, 'auth')
    }

    if (response.status === 404) {
      throw new GitHubError('Not found on GitHub.', 404, 'not-found')
    }

    if (!response.ok) {
      throw new GitHubError(`GitHub responded with status ${response.status}.`, response.status, 'unknown')
    }

    const value = (await response.json()) as T
    const etag = response.headers.get('etag')
    if (etag) this.etagCache.set(path, { etag, value })
    this.cache.set(path, { value, expiresAt: Date.now() + ttlMs })
    return value
  }

  async getRepo(fullName: string): Promise<RepositoryInfo> {
    const repo = await this.request<GitHubApiRepo>(`/repos/${fullName}`)
    return mapRepo(repo)
  }

  /** Returns null instead of throwing when a repository or release is missing. */
  async getRepoOrNull(fullName: string): Promise<RepositoryInfo | null> {
    try {
      return await this.getRepo(fullName)
    } catch (error) {
      if (error instanceof GitHubError && (error.kind === 'not-found' || error.kind === 'rate-limit')) return null
      return null
    }
  }

  async getLatestRelease(fullName: string): Promise<ReleaseInfo | null> {
    try {
      const release = await this.request<GitHubApiRelease>(`/repos/${fullName}/releases/latest`, 10 * 60 * 1000)
      return mapRelease(release)
    } catch (error) {
      if (error instanceof GitHubError && error.kind === 'not-found') return null
      throw error
    }
  }

  async getLatestReleaseOrNull(fullName: string): Promise<ReleaseInfo | null> {
    try {
      return await this.getLatestRelease(fullName)
    } catch {
      return null
    }
  }

  /** Recent non-draft, non-prerelease releases used for the release history view. */
  async getReleases(fullName: string, count = 8): Promise<ReleaseInfo[]> {
    try {
      const releases = await this.request<GitHubApiRelease[]>(
        `/repos/${fullName}/releases?per_page=${count}`,
        10 * 60 * 1000
      )
      return releases.filter((r) => !r.draft).map(mapRelease)
    } catch {
      return []
    }
  }

  async searchRepos(query: string, options: { perPage?: number; sort?: string } = {}): Promise<RepositoryInfo[]> {
    const perPage = Math.min(options.perPage ?? 24, 50)
    // Omitting `sort` lets GitHub rank by best match. Forcing `sort=stars` on a
    // loose text query does not rank by relevance but by popularity, which is
    // how a search for "remotion" ends up full of unrelated mega-repositories.
    const ranking =
      options.sort && options.sort !== 'best-match' ? `&sort=${options.sort}&order=desc` : ''
    const path = `/search/repositories?q=${encodeURIComponent(query)}&per_page=${perPage}${ranking}`
    const result = await this.request<{ items: GitHubApiRepo[] }>(path, 5 * 60 * 1000)
    return result.items.map(mapRepo)
  }

  /** Raw README markdown, cached for several hours. */
  async getReadmeText(fullName: string): Promise<string | null> {
    try {
      const readme = await this.request<{ content: string; encoding: string }>(
        `/repos/${fullName}/readme`,
        6 * 60 * 60 * 1000
      )
      if (readme.encoding !== 'base64') return null
      return Buffer.from(readme.content, 'base64').toString('utf8')
    } catch {
      return null
    }
  }

  /** First meaningful paragraph of the README, used as the full description. */
  async getReadmeExcerpt(fullName: string): Promise<string | null> {
    const text = await this.getReadmeText(fullName)
    return text ? extractExcerpt(text) : null
  }

  clearCache(): void {
    this.cache.clear()
    this.etagCache.clear()
  }
}

function mapRepo(repo: GitHubApiRepo): RepositoryInfo {
  return {
    provider: 'github',
    host: 'github.com',
    fullName: repo.full_name,
    url: repo.html_url,
    description: repo.description ?? '',
    homepage: repo.homepage && repo.homepage.trim() !== '' ? repo.homepage : null,
    ownerAvatarUrl: repo.owner?.avatar_url ?? null,
    ownerType: repo.owner?.type === 'Organization' ? 'Organization' : 'User',
    stars: repo.stargazers_count ?? 0,
    watchers: repo.subscribers_count ?? 0,
    forks: repo.forks_count ?? 0,
    openIssues: repo.open_issues_count ?? 0,
    language: repo.language ?? null,
    license: repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : (repo.license?.name ?? null),
    topics: Array.isArray(repo.topics) ? repo.topics : [],
    defaultBranch: repo.default_branch ?? 'main',
    createdAt: repo.created_at ?? null,
    pushedAt: repo.pushed_at ?? null,
    archived: Boolean(repo.archived),
    isFork: Boolean(repo.fork)
  }
}

function mapRelease(release: GitHubApiRelease): ReleaseInfo {
  const assets: ReleaseAsset[] = (release.assets ?? [])
    .map((asset) => {
      const platform = detectPlatform(asset.name)
      return {
        name: asset.name,
        url: asset.browser_download_url,
        sizeBytes: asset.size ?? 0,
        downloadCount: asset.download_count ?? 0,
        contentType: asset.content_type ?? '',
        platform,
        installable: platform === 'windows' && isWindowsInstallable(asset.name),
        digest: asset.digest ?? null
      }
    })
    .sort((a, b) => {
      // Installable Windows packages first, then other Windows assets, then the rest.
      const weight = (asset: ReleaseAsset): number =>
        asset.installable ? 0 : asset.platform === 'windows' ? 1 : asset.platform === 'unknown' ? 2 : 3
      return weight(a) - weight(b) || b.downloadCount - a.downloadCount
    })

  return {
    tag: release.tag_name,
    name: release.name ?? release.tag_name,
    publishedAt: release.published_at ?? null,
    htmlUrl: release.html_url,
    prerelease: Boolean(release.prerelease),
    body: (release.body ?? '').slice(0, 6000),
    assets
  }
}

/**
 * Turns raw README markdown into a short, human-readable paragraph.
 * Badges, HTML blocks, headings and images are removed so that only the
 * project's own prose survives.
 */
export function extractExcerpt(markdown: string, maxChars = 700): string | null {
  const withoutHtml = markdown
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, '')
    .split('\n')
    .filter((line) => {
      const trimmed = line.trim()
      if (trimmed === '') return false
      if (trimmed.startsWith('#')) return false
      if (/^\[!\[/.test(trimmed)) return false
      if (/^!\[/.test(trimmed)) return false
      if (/^\[!\[.*\]\(.*badge/.test(trimmed)) return false
      if (/^\|/.test(trimmed)) return false
      if (/^[-=]{3,}$/.test(trimmed)) return false
      if (/^<a\s/.test(trimmed)) return false
      if (/badge\.svg|shields\.io|badgen\.net|travis-ci|codecov/i.test(trimmed)) return false
      return true
    })
    .join('\n')

  const paragraphs = withoutHtml
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n/g, ' ').trim())
    .filter((p) => p.length > 40)

  const chosen = paragraphs.find((p) => !/^\[?[^\]]*\]\(http/.test(p)) ?? paragraphs[0]
  if (!chosen) return null

  const cleaned = chosen
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()

  return cleaned.length > maxChars ? `${cleaned.slice(0, maxChars).trimEnd()}…` : cleaned
}

export const github = new GitHubClient()
