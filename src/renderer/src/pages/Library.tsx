import { useMemo, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  Bookmark,
  Download,
  Heart,
  History,
  Package,
  RefreshCw,
  Sparkles
} from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { LibraryEntry, Software, UpdateCheckResult } from '@shared/types'
import { Badge } from '../components/Badge'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { softwarePath, SoftwareRow } from '../components/SoftwareTile'
import { bridge } from '../lib/bridge'
import { displayVersion, formatDate } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { useLanguage, useT } from '../lib/i18n'
import { useLibraryStore } from '../store/library'
import { notify } from '../store/toast'

const TABS = [
  { id: 'saved', labelKey: 'library.saved', icon: Bookmark },
  { id: 'favorites', labelKey: 'library.favorites', icon: Heart },
  { id: 'downloaded', labelKey: 'library.downloaded', icon: Download },
  { id: 'installed', labelKey: 'library.installed', icon: Package },
  { id: 'updates', labelKey: 'library.updates', icon: RefreshCw },
  { id: 'history', labelKey: 'library.history', icon: History }
] as const

type TabId = (typeof TABS)[number]['id']

const TAB_IDS: readonly string[] = TABS.map((tab) => tab.id)

export function Library() {
  const t = useT()
  const language = useLanguage()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab')
  const activeTab: TabId = TAB_IDS.includes(requested ?? '') ? (requested as TabId) : 'saved'

  const snapshot = useLibraryStore((state) => state.snapshot)
  const reconcile = useLibraryStore((state) => state.reconcile)
  const clearHistory = useLibraryStore((state) => state.clearHistory)

  const [scanning, setScanning] = useState(false)
  const [updates, setUpdates] = useState<UpdateCheckResult[] | null>(null)
  const [checking, setChecking] = useState(false)

  const ids = useMemo(() => {
    const set = new Set<string>()
    for (const entry of snapshot?.entries ?? []) {
      if (entry.saved || entry.favorite || entry.downloadedAt || entry.installedAt) set.add(entry.softwareId)
    }
    for (const id of snapshot?.recentlyViewed ?? []) set.add(id)
    return [...set].sort()
  }, [snapshot])

  const { data, loading } = useAsync(async () => {
    const resolved = await Promise.all(
      ids.map(async (id) => {
        try {
          return [id, await bridge.catalog.get(id)] as const
        } catch {
          return [id, null] as const
        }
      })
    )
    const map: Record<string, Software> = {}
    for (const [id, software] of resolved) if (software) map[id] = software
    return map
  }, [ids.join('|')])

  const catalogue = data ?? {}
  const entries = snapshot?.entries ?? []
  const entryById = new Map(entries.map((entry) => [entry.softwareId, entry]))

  const collect = (predicate: (entry: LibraryEntry) => boolean): Software[] =>
    entries
      .filter(predicate)
      .map((entry) => catalogue[entry.softwareId])
      .filter((software): software is Software => Boolean(software))

  const history = (snapshot?.recentlyViewed ?? [])
    .map((id) => catalogue[id])
    .filter((software): software is Software => Boolean(software))

  const saved = collect((entry) => entry.saved)
  const favorites = collect((entry) => entry.favorite)
  const downloaded = collect((entry) => Boolean(entry.downloadedAt))
  const installedItems = collect((entry) => Boolean(entry.installedAt))

  const runReconcile = async () => {
    setScanning(true)
    await reconcile()
    setScanning(false)
  }

  const runCheck = async () => {
    setChecking(true)
    try {
      setUpdates(await bridge.installed.checkUpdates())
    } catch {
      notify({ kind: 'error', title: t('library.updates'), text: t('errors.generic') })
    } finally {
      setChecking(false)
    }
  }

  const selectTab = (id: TabId) => {
    setParams(id === 'saved' ? {} : { tab: id }, { replace: true })
  }

  const renderRows = (items: Software[], trailing?: (software: Software) => ReactNode) => (
    <div className="stack gap-4" style={{ marginTop: 0 }}>
      {items.map((software) => (
        <SoftwareRow key={software.id} software={software} trailing={trailing ? trailing(software) : undefined} />
      ))}
    </div>
  )

  return (
    <div className="stack gap-4">
      <PageHeader
        title={t('library.title')}
        subtitle={t('library.subtitle')}
        actions={
          <>
            {activeTab === 'installed' ? (
              <button type="button" className="btn" onClick={() => void runReconcile()} disabled={scanning}>
                {scanning ? <span className="spinner" /> : <RefreshCw size={14} />}
                {scanning ? t('library.reconciling') : t('library.reconcile')}
              </button>
            ) : null}
            {activeTab === 'updates' ? (
              <button type="button" className="btn" onClick={() => void runCheck()} disabled={checking}>
                {checking ? <span className="spinner" /> : <RefreshCw size={14} />}
                {checking ? t('library.checking') : t('library.checkUpdates')}
              </button>
            ) : null}
            {activeTab === 'history' ? (
              <button type="button" className="btn" onClick={() => void clearHistory()}>
                <History size={14} />
                {t('library.clearHistory')}
              </button>
            ) : null}
          </>
        }
      />

      <div className="tabs" style={{ marginTop: 16 }}>
        {TABS.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              type="button"
              className={`tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => selectTab(tab.id)}
            >
              <Icon size={14} />
              {t(tab.labelKey)}
            </button>
          )
        })}
      </div>

      {loading && !data ? (
        <div className="stack gap-8" style={{ marginTop: 18 }}>
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="skeleton" style={{ height: 68 }} />
          ))}
        </div>
      ) : null}

      {data ? (
        <>
          {activeTab === 'saved'
            ? saved.length > 0
              ? renderRows(saved)
              : <EmptyState icon={Bookmark} title={t('library.emptySaved')} text={t('library.emptySavedText')} />
            : null}

          {activeTab === 'favorites'
            ? favorites.length > 0
              ? renderRows(favorites)
              : <EmptyState icon={Heart} title={t('library.emptyFavorites')} text={t('library.emptyFavoritesText')} />
            : null}

          {activeTab === 'downloaded'
            ? downloaded.length > 0
              ? renderRows(downloaded, (software) => {
                  const entry = entryById.get(software.id)
                  if (!entry?.downloadedAt) return undefined
                  return (
                    <span className="meta-item faint">
                      <Download size={12} />
                      {t('library.downloadedOn', { date: formatDate(entry.downloadedAt, language) })}
                    </span>
                  )
                })
              : <EmptyState icon={Download} title={t('library.emptyDownloaded')} text={t('library.emptyDownloadedText')} />
            : null}

          {activeTab === 'installed' ? (
            installedItems.length > 0 ? (
              <div className="stack gap-4" style={{ marginTop: 0 }}>
                {installedItems.map((software) => {
                  const entry = entryById.get(software.id)
                  return (
                    <SoftwareRow
                      key={software.id}
                      software={software}
                      trailing={
                        <span className="meta-item faint">
                          <Package size={12} />
                          {entry?.installedVersion
                            ? t('library.installedVersion', { version: displayVersion(entry.installedVersion) })
                            : t('library.detectedOn')}
                        </span>
                      }
                    />
                  )
                })}
                <p className="faint" style={{ fontSize: 12.5, padding: '6px 16px 0' }}>
                  {t('library.notDetectedNote')}
                </p>
              </div>
            ) : (
              <EmptyState
                icon={Package}
                title={t('library.emptyInstalled')}
                text={t('library.emptyInstalledText')}
                action={
                  <button type="button" className="btn primary" onClick={() => void runReconcile()} disabled={scanning}>
                    {scanning ? <span className="spinner" /> : <RefreshCw size={14} />}
                    {scanning ? t('library.reconciling') : t('library.reconcile')}
                  </button>
                }
              />
            )
          ) : null}

          {activeTab === 'updates' ? (
            updates === null || updates.length === 0 ? (
              <EmptyState
                icon={RefreshCw}
                title={t('library.emptyUpdates')}
                text={t('library.emptyUpdatesText')}
                action={
                  <button type="button" className="btn primary" onClick={() => void runCheck()} disabled={checking}>
                    {checking ? <span className="spinner" /> : <RefreshCw size={14} />}
                    {checking ? t('library.checking') : t('library.checkUpdates')}
                  </button>
                }
              />
            ) : (
              <div className="stack gap-12" style={{ marginTop: 18 }}>
                {updates.map((result) => (
                  <div key={result.softwareId} className="panel" style={{ padding: 16 }}>
                    <div className="hstack between wrap gap-8">
                      <div style={{ minWidth: 0 }}>
                        <button
                          type="button"
                          className="row-title"
                          style={{ display: 'block', textAlign: 'left' }}
                          onClick={() => navigate(softwarePath(result.softwareId))}
                        >
                          {result.name}
                        </button>
                        <div className="faint" style={{ fontSize: 12.5, marginTop: 4 }}>
                          {t('library.installedVersion', { version: displayVersion(result.installedVersion) })} ·{' '}
                          {t('library.latestVersion', { version: displayVersion(result.latestVersion) })}
                        </div>
                      </div>
                      {result.outdated === true ? (
                        <Badge tone="violet">{t('library.updateAvailable')}</Badge>
                      ) : result.outdated === false ? (
                        <Badge tone="verified">{t('library.upToDate')}</Badge>
                      ) : (
                        <Badge tone="unverified">{t('library.cannotCompare')}</Badge>
                      )}
                    </div>

                    {result.outdated === null ? (
                      <div className="notice warn" style={{ marginTop: 12 }}>
                        <AlertTriangle size={14} />
                        <div>{t('library.cannotCompareText')}</div>
                      </div>
                    ) : null}

                    <div className="hstack gap-8 wrap" style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => navigate(softwarePath(result.softwareId))}
                      >
                        {t('library.openDetails')}
                      </button>
                      {result.releaseUrl ? (
                        <button
                          type="button"
                          className="btn sm ghost"
                          onClick={() => void bridge.system.openExternal(result.releaseUrl as string)}
                        >
                          {t('library.viewRelease')}
                        </button>
                      ) : null}
                      {result.publishedAt ? (
                        <span className="faint" style={{ fontSize: 12, marginLeft: 'auto' }}>
                          {t('library.releaseDate', { date: formatDate(result.publishedAt, language) })}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : null}

          {activeTab === 'history'
            ? history.length > 0
              ? renderRows(history)
              : <EmptyState icon={Sparkles} title={t('library.emptyHistory')} text={t('library.emptyHistoryText')} />
            : null}
        </>
      ) : null}
    </div>
  )
}
