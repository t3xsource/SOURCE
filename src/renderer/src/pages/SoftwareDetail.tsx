import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  GitBranch,
  Heart,
  Info,
  Package,
  ShieldCheck,
  Sparkles,
  Star
} from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import type { ReleaseAsset, ReleaseInfo } from '@shared/types'
import { AppIcon } from '../components/AppIcon'
import { Badge, VerificationBadge } from '../components/Badge'
import { ConfirmDialog } from '../components/Modal'
import { EmptyState } from '../components/EmptyState'
import { SectionHeader } from '../components/SectionHeader'
import { Select } from '../components/Select'
import { platformSummary } from '../components/SoftwareTile'
import { bridge } from '../lib/bridge'
import { displayVersion, formatBytes, formatCount, formatDate, relativeTime } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { useDictionary, useLanguage, useT } from '../lib/i18n'
import { notify } from '../store/toast'
import { useDownloadsStore } from '../store/downloads'
import { useLibraryStore } from '../store/library'
import { useSettingsStore } from '../store/settings'

const DISTRIBUTION_LABEL: Record<string, string> = {
  'official-release': 'detail.officialSource',
  'official-website': 'detail.officialSource',
  'community-build': 'detail.communityBuild',
  'package-manager': 'detail.officialSource',
  'source-only': 'detail.noDistribution'
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  )
}

export function SoftwareDetail() {
  const { id = '' } = useParams()
  const t = useT()
  const language = useLanguage()
  const navigate = useNavigate()
  const dictionary = useDictionary()

  const { data: software, error, loading } = useAsync(() => bridge.catalog.get(id), [id])

  const entry = useLibraryStore((state) => state.snapshot?.entries.find((item) => item.softwareId === id))
  const toggleSaved = useLibraryStore((state) => state.toggleSaved)
  const toggleFavorite = useLibraryStore((state) => state.toggleFavorite)
  const recordView = useLibraryStore((state) => state.recordView)

  const downloads = useDownloadsStore((state) => state.items)
  const startDownload = useDownloadsStore((state) => state.start)

  const settings = useSettingsStore((state) => state.settings)
  const [showHashes, setShowHashes] = useState(settings?.security.showHashesByDefault ?? false)
  const [pendingAsset, setPendingAsset] = useState<ReleaseAsset | null>(null)
  const [versions, setVersions] = useState<ReleaseInfo[]>([])
  const [selectedTag, setSelectedTag] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void bridge.catalog
      .releases(id)
      .then((list) => {
        if (alive) setVersions(list)
      })
      .catch(() => {
        if (alive) setVersions([])
      })
    return () => {
      alive = false
    }
  }, [id])

  useEffect(() => {
    if (software) void recordView(software.id)
  }, [software, recordView])

  if (loading && !software) {
    return (
      <div className="stack gap-16" style={{ marginTop: 24 }}>
        <div className="skeleton" style={{ height: 128 }} />
        <div className="skeleton" style={{ height: 260 }} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="notice danger" style={{ marginTop: 24 }}>
        <AlertTriangle size={15} />
        <div>{error}</div>
      </div>
    )
  }

  if (!software) {
    return (
      <EmptyState
        icon={Package}
        title={t('detail.notFound')}
        text={t('detail.notFoundText')}
        action={
          <button type="button" className="btn primary" onClick={() => navigate('/discover')}>
            {t('detail.backToDiscover')}
          </button>
        }
      />
    )
  }

  const release = versions.find((entry) => entry.tag === selectedTag) ?? software.latestRelease
  const repository = software.repository
  const installable = (release?.assets ?? []).filter((asset) => asset.installable)
  const assets = installable.length > 0 ? installable : release?.assets ?? []
  const saved = entry?.saved ?? false
  const favorite = entry?.favorite ?? false
  const sourceOnly = software.distribution.kind === 'source-only'

  const activeDownload = downloads.find(
    (item) =>
      item.softwareId === software.id &&
      (item.status === 'queued' ||
        item.status === 'downloading' ||
        item.status === 'paused' ||
        item.status === 'verifying')
  )
  const showInstallHelp = downloads.some(
    (item) => item.softwareId === software.id && item.status === 'completed'
  )

  const beginDownload = async (asset: ReleaseAsset) => {
    const expected = asset.digest?.replace(/^sha256:/i, '') ?? null
    const item = await startDownload({
      softwareId: software.id,
      softwareName: software.name,
      softwareVersion: release?.tag ?? null,
      url: asset.url,
      filename: asset.name,
      expectedSha256: expected
    })
    if (item) notify({ kind: 'info', title: software.name, text: t('downloads.status.downloading') })
  }

  const requestDownload = (asset: ReleaseAsset) => {
    const needsConfirmation =
      (software.verification === 'unverified' || software.verification === 'flagged') &&
      Boolean(settings?.security.confirmUnverifiedDownloads)
    if (needsConfirmation) {
      setPendingAsset(asset)
      return
    }
    void beginDownload(asset)
  }

  // GitHub publishes a tagged source archive for every release, so a repository
  // that ships no binary can still be obtained without leaving the app.
  const sourceTag = release?.tag ?? null
  const sourceSlug = repository?.fullName.split('/')[1] ?? null
  const sourceName = sourceSlug && sourceTag ? `${sourceSlug}-${sourceTag}.zip` : null
  const sourceUrl =
    repository && sourceTag
      ? `https://github.com/${repository.fullName}/archive/refs/tags/${sourceTag}.zip`
      : null
  const sourceItem = sourceUrl ? downloads.find((item) => item.url === sourceUrl) : undefined
  const sourceBusy = sourceItem?.status === 'downloading' || sourceItem?.status === 'queued'

  const beginSourceDownload = async () => {
    if (!sourceUrl || !sourceName || !sourceTag) return
    const item = await startDownload({
      softwareId: software.id,
      softwareName: software.name,
      softwareVersion: sourceTag,
      url: sourceUrl,
      filename: sourceName,
      expectedSha256: null
    })
    if (item) notify({ kind: 'info', title: software.name, text: t('downloads.status.downloading') })
  }

  const openExternal = (url: string) => void bridge.system.openExternal(url)

  return (
    <div className="stack gap-4">
      <header className="hstack gap-20 wrap" style={{ padding: '26px 0 4px', alignItems: 'flex-start' }}>
        <AppIcon name={software.name} iconUrl={software.iconUrl} size="xl" />
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="hstack gap-8 wrap">
            <h1 className="page-title" style={{ fontSize: 32 }}>
              {software.name}
            </h1>
            <VerificationBadge status={software.verification} long />
            {software.official ? (
              <Badge tone="neutral">{t('detail.official')}</Badge>
            ) : (
              <Badge tone="unofficial">{t('detail.unofficial')}</Badge>
            )}
          </div>
          <p className="page-sub" style={{ marginTop: 6 }}>
            {software.tagline || software.description}
          </p>
          <div className="chip-row" style={{ marginTop: 14 }}>
            <span className="chip">{software.developer}</span>
            {software.categories.map((category) => (
              <button
                key={category}
                type="button"
                className="chip"
                onClick={() => navigate(`/category/${category}`)}
              >
                {(dictionary.categories as Record<string, string>)[category] ?? category}
              </button>
            ))}
            {release ? <span className="chip">{displayVersion(release.tag)}</span> : null}
            <span className="chip">{platformSummary(software.platforms, dictionary)}</span>
          </div>
        </div>
        <div className="hstack gap-8 wrap">
          <button type="button" className="btn" onClick={() => void toggleSaved(software.id)} aria-pressed={saved}>
            <Bookmark size={14} fill={saved ? 'currentColor' : 'none'} />
            {saved ? t('detail.saved') : t('detail.save')}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void toggleFavorite(software.id)}
            aria-pressed={favorite}
          >
            <Heart size={14} fill={favorite ? 'currentColor' : 'none'} />
            {favorite ? t('detail.favorited') : t('detail.favorite')}
          </button>
        </div>
      </header>

      {software.verification === 'flagged' ? (
        <div className="notice danger" style={{ marginTop: 16 }}>
          <AlertTriangle size={15} />
          <div>
            <strong>{t('detail.flagged')}</strong>
            <div style={{ marginTop: 4 }}>{software.verificationNote ?? t('detail.flaggedDesc')}</div>
          </div>
        </div>
      ) : null}

      {software.verification === 'source' ? (
        <div className="notice easter" style={{ marginTop: 16 }}>
          <Sparkles size={15} />
          <div>
            <strong>{t('detail.source')}</strong>
            <div style={{ marginTop: 4 }}>{t('detail.sourceDesc')}</div>
          </div>
        </div>
      ) : null}

      {!software.official ? (
        <div className="notice warn" style={{ marginTop: 12 }}>
          <Info size={15} />
          <div>{software.distribution.note ?? t('detail.unofficialNote')}</div>
        </div>
      ) : null}

      <div className="detail-grid" style={{ marginTop: 20 }}>
        <div className="stack gap-4">
          <section className="section" style={{ marginTop: 0 }}>
            <SectionHeader title={t('detail.about')} />
            <p className="prose">{software.description || t('common.notAvailable')}</p>
            {software.tags.length > 0 ? (
              <div className="chip-row" style={{ marginTop: 14 }}>
                {software.tags.slice(0, 14).map((tag) => (
                  <span key={tag} className="chip">
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          <section className="section">
            <SectionHeader title={t('detail.screenshots')} />
            {software.screenshots.length === 0 ? (
              <EmptyState
                icon={ExternalLink}
                title={t('detail.noScreenshots')}
                text={t('detail.noScreenshotsText')}
                action={
                  repository ? (
                    <button type="button" className="btn sm" onClick={() => openExternal(repository.url)}>
                      {t('detail.openRepository')}
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="gallery">
                {software.screenshots.map((screenshot) => (
                  <img key={screenshot} src={screenshot} alt="" loading="lazy" />
                ))}
              </div>
            )}
          </section>

          {release && release.body.trim().length > 0 ? (
            <section className="section">
              <SectionHeader title={t('detail.releaseNotes')} note={displayVersion(release.tag)} />
              <p className="prose" style={{ maxHeight: 340, overflow: 'auto' }}>
                {release.body}
              </p>
            </section>
          ) : null}

          {repository ? (
            <section className="section">
              <SectionHeader title={t('detail.statistics')} note={relativeTime(repository.pushedAt, t)} />
              <div className="stats">
                <Stat label={t('detail.stars')} value={formatCount(repository.stars)} />
                <Stat label={t('detail.forks')} value={formatCount(repository.forks)} />
                <Stat label={t('detail.watchers')} value={formatCount(repository.watchers)} />
                <Stat label={t('detail.openIssues')} value={formatCount(repository.openIssues)} />
                <Stat label={t('detail.language')} value={repository.language ?? '—'} />
                <Stat label={t('detail.created')} value={formatDate(repository.createdAt, language)} />
              </div>
            </section>
          ) : null}
        </div>

        <aside className="detail-side">
          <div className="glass" style={{ padding: 20 }}>
            <div className="hstack between gap-8 wrap" style={{ marginBottom: 14 }}>
              <span className="badge violet">
                <Download size={11} />
                {t('detail.downloadOptions')}
              </span>
              {release ? <span className="faint mono" style={{ minWidth: 0 }}>{displayVersion(release.tag)}</span> : null}
            </div>

            {activeDownload ? (
              <div className="stack gap-8" style={{ marginBottom: 14 }}>
                <div className="hstack between faint" style={{ fontSize: 12 }}>
                  <span>{t(`downloads.status.${activeDownload.status}`)}</span>
                  <span className="mono">
                    {formatBytes(activeDownload.receivedBytes)} / {formatBytes(activeDownload.totalBytes)}
                  </span>
                </div>
                <div className="progress">
                  <span
                    style={{
                      width:
                        activeDownload.totalBytes > 0
                          ? `${Math.round((activeDownload.receivedBytes / activeDownload.totalBytes) * 100)}%`
                          : '0%'
                    }}
                  />
                </div>
              </div>
            ) : null}

            {versions.length > 1 ? (
              <div className="field" style={{ marginBottom: 14 }}>
                <span className="field-label">{t('detail.chooseVersion')}</span>
                <Select
                  id="version-select"
                  ariaLabel={t('detail.chooseVersion')}
                  value={release?.tag ?? ''}
                  onChange={setSelectedTag}
                  options={versions.map((entry, index) => ({
                    value: entry.tag,
                    label: displayVersion(entry.tag),
                    hint:
                      [
                        index === 0 ? t('detail.latestVersion') : null,
                        entry.prerelease ? t('detail.prerelease') : null
                      ]
                        .filter(Boolean)
                        .join(' · ') || null
                  }))}
                />
              </div>
            ) : null}

            {sourceOnly ? (
              <>
                <p className="prose" style={{ marginBottom: 14 }}>
                  {t('detail.noDistributionText')}
                </p>
                <button
                  type="button"
                  className="btn primary"
                  style={{ width: '100%' }}
                  onClick={() => repository && openExternal(repository.url)}
                >
                  <GitBranch size={14} />
                  {t('detail.openRepository')}
                </button>
              </>
            ) : assets.length > 0 ? (
              <div className="stack gap-8">
                {assets.map((asset) => {
                  const item = downloads.find((entryItem) => entryItem.url === asset.url)
                  const busy = item?.status === 'downloading' || item?.status === 'queued'
                  return (
                    <div key={asset.url} className="panel" style={{ padding: 12 }}>
                      <div className="hstack between gap-8 wrap" style={{ alignItems: 'flex-start' }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="mono" style={{ fontSize: 12.5 }}>
                            {asset.name}
                          </div>
                          <div className="faint" style={{ fontSize: 11.5, marginTop: 4 }}>
                            {formatBytes(asset.sizeBytes)}
                            {asset.downloadCount > 0
                              ? ` · ${t('detail.assetDownloads', { count: formatCount(asset.downloadCount) })}`
                              : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn sm primary"
                          disabled={busy}
                          onClick={() => requestDownload(asset)}
                        >
                          {item?.status === 'completed' ? <CheckCircle2 size={13} /> : <Download size={13} />}
                          {item?.status === 'completed'
                            ? t('detail.downloaded')
                            : busy
                              ? t('detail.downloading', {
                                  percent: item.totalBytes
                                    ? Math.round((item.receivedBytes / item.totalBytes) * 100)
                                    : 0
                                })
                              : t('detail.install')}
                        </button>
                      </div>
                      {showHashes ? (
                        <div className="mono" style={{ marginTop: 8 }}>
                          {item?.sha256 ?? asset.digest ?? t('detail.notAvailable')}
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            ) : (
              <>
                <p className="prose" style={{ marginBottom: 14 }}>
                  {t('detail.noAssets')}
                </p>
                <button
                  type="button"
                  className="btn primary"
                  style={{ width: '100%' }}
                  onClick={() => openExternal(software.distribution.url)}
                >
                  <ExternalLink size={14} />
                  {software.distribution.label}
                </button>
              </>
            )}

            {sourceUrl && sourceName ? (
              <div style={{ marginTop: 14 }}>
                <div className="hstack between gap-8 wrap" style={{ marginBottom: 8 }}>
                  <span className="field-label">{t('detail.sourceCode')}</span>
                  <span className="faint mono" style={{ fontSize: 11 }}>
                    .zip
                  </span>
                </div>
                <div className="panel" style={{ padding: 12 }}>
                  <div className="hstack between gap-8 wrap" style={{ alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="mono" style={{ fontSize: 12.5, overflowWrap: 'anywhere' }}>
                        {sourceName}
                      </div>
                      <div className="faint" style={{ fontSize: 11.5, marginTop: 4 }}>
                        {t('detail.sourceHint')}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={sourceBusy}
                      onClick={() => void beginSourceDownload()}
                    >
                      {sourceItem?.status === 'completed' ? (
                        <CheckCircle2 size={13} />
                      ) : (
                        <GitBranch size={13} />
                      )}
                      {sourceItem?.status === 'completed'
                        ? t('detail.downloaded')
                        : t('detail.downloadSource')}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {showInstallHelp ? (
              <div className="notice good" style={{ marginTop: 14 }}>
                <Info size={14} />
                <div>
                  <strong>{t('detail.installHelp')}</strong>
                  <div style={{ marginTop: 4 }}>{t('detail.installHelpText')}</div>
                </div>
              </div>
            ) : null}

            <div className="divider" />

            <dl className="kv">
              <dt>{t('detail.version')}</dt>
              <dd>{displayVersion(release?.tag)}</dd>
              <dt>{t('detail.released')}</dt>
              <dd>{formatDate(release?.publishedAt, language)}</dd>
              <dt>{t('detail.platform')}</dt>
              <dd>{platformSummary(software.platforms, dictionary)}</dd>
              <dt>{t('detail.license')}</dt>
              <dd>{repository?.license ?? t('common.unknown')}</dd>
              <dt>{t('detail.developer')}</dt>
              <dd>{software.developer}</dd>
            </dl>

            <div className="stack gap-8" style={{ marginTop: 16 }}>
              {repository ? (
                <button type="button" className="btn" onClick={() => openExternal(repository.url)}>
                  <GitBranch size={14} />
                  {t('detail.openRepository')}
                  <ArrowUpRight size={13} />
                </button>
              ) : null}
              {software.website ? (
                <button type="button" className="btn" onClick={() => openExternal(software.website as string)}>
                  <ExternalLink size={14} />
                  {t('detail.visitWebsite')}
                </button>
              ) : null}
            </div>
          </div>

          <div className="glass" style={{ padding: 20 }}>
            <div className="hstack between" style={{ marginBottom: 14 }}>
              <span className="badge neutral">
                <ShieldCheck size={11} />
                {t('detail.security')}
              </span>
              <button type="button" className="section-more" onClick={() => setShowHashes((value) => !value)}>
                {showHashes ? t('detail.hideHashes') : t('detail.showHashes')}
              </button>
            </div>

            <VerificationBadge status={software.verification} long />
            <p className="prose" style={{ marginTop: 10, fontSize: 13 }}>
              {software.verification === 'verified'
                ? t('detail.verifiedDesc')
                : software.verification === 'flagged'
                  ? software.verificationNote ?? t('detail.flaggedDesc')
                  : software.verification === 'source'
                    ? t('detail.sourceDesc')
                    : t('detail.unverifiedDesc')}
            </p>

            <div className="divider" />

            <dl className="kv">
              <dt>{t('detail.provenance')}</dt>
              <dd>{repository?.fullName ?? t('common.unknown')}</dd>
              <dt>{t('detail.downloadOptions')}</dt>
              <dd>{t(DISTRIBUTION_LABEL[software.distribution.kind] ?? 'detail.officialSource')}</dd>
              <dt>{t('detail.categories')}</dt>
              <dd>
                {software.categories
                  .map((category) => (dictionary.categories as Record<string, string>)[category] ?? category)
                  .join(', ') || '—'}
              </dd>
            </dl>

            {showHashes && assets.length > 0 ? (
              <>
                <div className="divider" />
                <div className="field-label" style={{ marginBottom: 8 }}>
                  {t('detail.hashes')}
                </div>
                <div className="stack gap-8">
                  {assets.map((asset) => (
                    <div key={asset.url}>
                      <div className="faint" style={{ fontSize: 11.5 }}>
                        {asset.name}
                      </div>
                      <div className="mono">{asset.digest ?? t('detail.hashUnknown')}</div>
                    </div>
                  ))}
                </div>
              </>
            ) : null}

            <div className="notice warn" style={{ marginTop: 16 }}>
              <AlertTriangle size={14} />
              <div>{t('detail.securityNote')}</div>
            </div>
          </div>

          <div className="glass" style={{ padding: 20 }}>
            <div className="hstack gap-8" style={{ marginBottom: 10 }}>
              <CalendarClock size={14} />
              <span className="setting-name">
                {t('detail.lastChecked', {
                  date: software.lastCheckedAt ? formatDate(software.lastCheckedAt, language) : '—'
                })}
              </span>
            </div>
            {repository ? (
              <div className="hstack gap-8">
                <Star size={13} />
                <span className="faint" style={{ fontSize: 12.5 }}>
                  {formatCount(repository.stars)} · {relativeTime(repository.pushedAt, t)}
                </span>
              </div>
            ) : null}
            <p className="faint" style={{ fontSize: 12.5, marginTop: 10, lineHeight: 1.6 }}>
              {t('detail.installHelpText')}
            </p>
          </div>
        </aside>
      </div>

      {pendingAsset ? (
        <ConfirmDialog
          title={t('detail.confirmUnverifiedTitle')}
          text={t('detail.confirmUnverifiedText')}
          confirmLabel={t('detail.continueDownload')}
          cancelLabel={t('common.cancel')}
          danger
          onCancel={() => setPendingAsset(null)}
          onConfirm={() => {
            const asset = pendingAsset
            setPendingAsset(null)
            void beginDownload(asset)
          }}
        />
      ) : null}
    </div>
  )
}
