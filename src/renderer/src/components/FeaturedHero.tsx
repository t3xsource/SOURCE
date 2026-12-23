import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { Star } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { Software } from '@shared/types'
import { VerificationBadge } from './Badge'
import { formatCount } from '../lib/format'
import { useT } from '../lib/i18n'
import { bridge } from '../lib/bridge'
import { softwarePath } from './SoftwareTile'
import { useSettingsStore } from '../store/settings'

/**
 * The featured area. Only real project imagery is ever used as a backdrop,
 * and only projects flagged as featured upstream appear here.
 */
export function FeaturedHero({ items }: { items: Software[] }) {
  const navigate = useNavigate()
  const t = useT()
  const showArtwork = useSettingsStore((state) => state.settings?.appearance.showArtwork ?? true)
  const reduceMotion = useSettingsStore((state) => state.settings?.appearance.reduceMotion ?? false)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (items.length <= 1 || reduceMotion) return
    const timer = window.setInterval(() => {
      setIndex((value) => (value + 1) % items.length)
    }, 7000)
    return () => window.clearInterval(timer)
  }, [items.length, reduceMotion])

  if (items.length === 0) return null

  const software = items[index % items.length]
  const artwork = software.artworkUrl ?? software.screenshots[0] ?? null

  return (
    <section className="hero">
      {showArtwork && artwork ? (
        <div className="hero-backdrop" style={{ backgroundImage: `url("${artwork}")` }} />
      ) : null}
      <div style={{ position: 'relative', maxWidth: 720 }}>
        <div className="hero-eyebrow">{t('discover.eyebrow')}</div>
        <h1 className="hero-title">{software.name}</h1>
        <div className="hstack gap-8 wrap" style={{ marginTop: 12 }}>
          <VerificationBadge status={software.verification} />
          <span className="badge violet">{software.developer}</span>
          {software.repository ? (
            <span className="badge neutral">
              <Star size={11} />
              {formatCount(software.repository.stars)}
            </span>
          ) : null}
        </div>
        <p className="hero-text">{software.tagline || software.description}</p>
        <div className="hero-actions">
          <button type="button" className="btn primary" onClick={() => navigate(softwarePath(software.id))}>
            {t('discover.openDetail')}
          </button>
          {software.repository ? (
            <button
              type="button"
              className="btn ghost"
              onClick={() => void bridge.system.openExternal(software.repository!.url)}
            >
              {t('detail.openRepository')}
            </button>
          ) : null}
        </div>
      </div>
      {items.length > 1 ? (
        <div className="hero-dots">
          {items.map((item, dotIndex) => (
            <button
              key={item.id}
              type="button"
              className={clsx('hero-dot', dotIndex === index % items.length && 'active')}
              onClick={() => setIndex(dotIndex)}
              aria-label={item.name}
              title={item.name}
            />
          ))}
        </div>
      ) : null}
    </section>
  )
}
