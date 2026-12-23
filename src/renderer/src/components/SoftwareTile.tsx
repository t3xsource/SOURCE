import type { ReactNode } from 'react'
import { Monitor, Star, Tag } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { Platform, Software } from '@shared/types'
import { AppIcon } from './AppIcon'
import { VerificationBadge } from './Badge'
import { displayVersion, formatCount, truncate } from '../lib/format'
import { useDictionary, useT } from '../lib/i18n'
import { useSettingsStore } from '../store/settings'

export function softwarePath(id: string): string {
  return `/software/${encodeURIComponent(id)}`
}

export function platformSummary(platforms: Platform[], dictionary: ReturnType<typeof useDictionary>): string {
  if (platforms.length === 0) return dictionary.platforms.unknown
  return platforms.map((platform) => dictionary.platforms[platform]).join(' · ')
}

interface SoftwareTileProps {
  software: Software
  /** Optional line explaining why SOURCE surfaced this item. */
  reason?: string | null
}

export function SoftwareTile({ software, reason }: SoftwareTileProps) {
  const navigate = useNavigate()
  const t = useT()
  const dictionary = useDictionary()
  const showArtwork = useSettingsStore((state) => state.settings?.appearance.showArtwork ?? true)

  const artwork = software.artworkUrl ?? software.screenshots[0] ?? null

  return (
    <article
      className="tile"
      role="button"
      tabIndex={0}
      onClick={() => navigate(softwarePath(software.id))}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          navigate(softwarePath(software.id))
        }
      }}
    >
      {showArtwork && artwork ? (
        <div className="tile-art" style={{ backgroundImage: `url("${artwork}")` }} />
      ) : null}
      <div className="hstack gap-12">
        <AppIcon name={software.name} iconUrl={software.iconUrl} size="sm" />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="tile-title">{software.name}</div>
          <div className="tile-sub">{software.developer}</div>
        </div>
      </div>
      <p className="tile-sub clamp-2" style={{ whiteSpace: 'normal', lineHeight: 1.55 }}>
        {reason ?? truncate(software.tagline || software.description, 120)}
      </p>
      <div className="chip-row">
        <VerificationBadge status={software.verification} />
        {!software.official ? <span className="badge unofficial">{t('detail.unofficial')}</span> : null}
        {software.platforms.length > 0 ? (
          <span className="badge neutral">{platformSummary(software.platforms, dictionary)}</span>
        ) : null}
      </div>
    </article>
  )
}

export function SoftwareRow({ software, trailing }: { software: Software; trailing?: ReactNode }) {
  const navigate = useNavigate()
  const t = useT()
  const dictionary = useDictionary()
  const stars = software.repository?.stars ?? null

  return (
    <div
      className="row-item"
      role="button"
      tabIndex={0}
      onClick={() => navigate(softwarePath(software.id))}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          navigate(softwarePath(software.id))
        }
      }}
    >
      <AppIcon name={software.name} iconUrl={software.iconUrl} />
      <div className="row-main">
        <div className="row-title">
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {software.name}
          </span>
          <VerificationBadge status={software.verification} />
          {!software.official ? <span className="badge unofficial">{t('detail.unofficial')}</span> : null}
        </div>
        <div className="row-sub">{software.tagline || software.developer}</div>
      </div>
      <div className="row-meta">
        {stars !== null ? (
          <span className="meta-item">
            <Star size={12} />
            {formatCount(stars)}
          </span>
        ) : null}
        {software.latestRelease ? (
          <span className="meta-item">
            <Tag size={12} />
            {displayVersion(software.latestRelease.tag)}
          </span>
        ) : null}
        <span className="meta-item">
          <Monitor size={12} />
          {platformSummary(software.platforms, dictionary)}
        </span>
      </div>
      {trailing}
    </div>
  )
}
