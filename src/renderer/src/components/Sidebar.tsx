import { Compass, Download, Heart, Library as LibraryIcon, Settings as SettingsIcon, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react'
import type { ComponentType } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Logo } from './Logo'
import { useT } from '../lib/i18n'
import { useSettingsStore } from '../store/settings'
import { useLibraryStore } from '../store/library'
import { useDownloadsStore } from '../store/downloads'
import { bridge } from '../lib/bridge'

interface NavEntry {
  id: string
  path: string
  labelKey: string
  icon: ComponentType<{ size?: number | string }>
}

const BROWSE: NavEntry[] = [
  { id: 'discover', path: '/discover', labelKey: 'nav.discover', icon: Compass },
  { id: 'trending', path: '/trending', labelKey: 'nav.trending', icon: TrendingUp },
  { id: 'finder', path: '/finder', labelKey: 'nav.finder', icon: Sparkles }
]

const PERSONAL: NavEntry[] = [
  { id: 'library', path: '/library', labelKey: 'nav.library', icon: LibraryIcon }
]

export function Sidebar() {
  const t = useT()
  const navigate = useNavigate()
  const adminMode = useSettingsStore((state) => state.settings?.adminMode ?? false)
  const snapshot = useLibraryStore((state) => state.snapshot)
  const downloads = useDownloadsStore((state) => state.items)

  const libraryCount = (snapshot?.entries ?? []).filter(
    (entry) => entry.saved || entry.favorite || entry.downloadedAt || entry.installedAt
  ).length
  const activeDownloads = downloads.filter(
    (item) => item.status === 'downloading' || item.status === 'queued' || item.status === 'paused'
  ).length

  const go = (path: string, id: string) => {
    navigate(path)
    void bridge.settings.update({ lastSection: id })
  }

  const renderEntry = (entry: NavEntry, count = 0) => {
    const Icon = entry.icon
    return (
      <button
        key={entry.id}
        type="button"
        className="nav-item"
        onClick={() => go(entry.path, entry.id)}
      >
        <Icon size={16} />
        {t(entry.labelKey)}
        {count > 0 ? <span className="count">{count}</span> : null}
      </button>
    )
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <Logo size={28} className="brand-mark" />
        <span className="brand-name">SOURCE</span>
      </div>

      <nav className="nav">
        <div className="nav-label">{t('nav.browse')}</div>
        {BROWSE.map((entry) => renderEntry(entry))}
        <div className="nav-label">{t('nav.yourSpace')}</div>
        {PERSONAL.map((entry) => renderEntry(entry, libraryCount))}
      </nav>

      <div className="sidebar-footer">
        <NavLink
          to="/library?tab=downloaded"
          className="nav-item"
          onClick={() => void bridge.settings.update({ lastSection: 'library' })}
          style={{ display: downloads.length > 0 ? undefined : 'none' }}
        >
          <Download size={16} />
          {t('downloads.title')}
          {activeDownloads > 0 ? <span className="count">{activeDownloads}</span> : null}
        </NavLink>
        <NavLink
          to="/library?tab=favorites"
          className="nav-item"
          onClick={() => void bridge.settings.update({ lastSection: 'library' })}
        >
          <Heart size={16} />
          {t('library.favorites')}
        </NavLink>
        <button
          type="button"
          className="nav-item"
          onClick={() => go('/settings', 'settings')}
        >
          <SettingsIcon size={16} />
          {t('nav.settings')}
        </button>
        {adminMode ? (
          <button type="button" className="nav-item" onClick={() => go('/admin', 'admin')}>
            <ShieldCheck size={16} />
            {t('nav.admin')}
          </button>
        ) : null}
      </div>
    </aside>
  )
}
