import type { Language } from '@shared/types'

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']

/** Human-readable file size. Returns an em dash when the value is unknown. */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) return '—'
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = value >= 100 || unit === 0 ? 0 : value >= 10 ? 1 : 2
  return `${value.toFixed(digits)} ${UNITS[unit]}`
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const plain = new Intl.NumberFormat('en')

/** Compact count such as 12.3K or 1.2M. */
export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  if (value < 1000) return plain.format(value)
  return compact.format(value)
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${Math.round(value)} %`
}

export function formatDate(iso: string | null | undefined, language: Language): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  }).format(date)
}

export function formatDateTime(iso: string | null | undefined, language: Language): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(date)
}

/** Relative time expressed with the active dictionary, e.g. "3d ago". */
export function relativeTime(
  iso: string | null | undefined,
  t: (key: string, vars?: Record<string, string | number>) => string
): string {
  if (!iso) return '—'
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return '—'
  const seconds = Math.max(0, Math.round((Date.now() - time) / 1000))
  if (seconds < 60) return t('time.justNow')
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return t('time.minutesAgo', { count: minutes })
  const hours = Math.round(minutes / 60)
  if (hours < 24) return t('time.hoursAgo', { count: hours })
  const days = Math.round(hours / 24)
  if (days < 31) return t('time.daysAgo', { count: days })
  const months = Math.round(days / 30)
  return t('time.monthsAgo', { count: months })
}

/** Displays a release tag without the leading `v`. */
export function displayVersion(tag: string | null | undefined): string {
  if (!tag) return '—'
  return tag.replace(/^v/i, '')
}

/** Initials used for placeholder icons; never a fabricated brand mark. */
export function initials(name: string): string {
  const cleaned = name
    .replace(/[^\p{L}\p{N}\s.+-]/gu, ' ')
    .split(/[\s.+-]+/)
    .filter((part) => part.length > 0)
  if (cleaned.length === 0) return '?'
  if (cleaned.length === 1) return cleaned[0].slice(0, 2).toUpperCase()
  return `${cleaned[0][0]}${cleaned[1][0]}`.toUpperCase()
}

/**
 * A deterministic hue derived from the project name so that placeholder icons
 * are visually distinct but never imitate a real logo.
 */
export function placeholderHue(seed: string): number {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 360
  }
  return hash
}

export function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max).trimEnd()}…` : value
}
