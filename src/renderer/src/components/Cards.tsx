import type { CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { categoryColor } from '@shared/categories'
import { iconFor } from '../lib/icons'
import { useDictionary, useT } from '../lib/i18n'

interface CategoryCardProps {
  id: string
  icon: string
  count?: number | null
  /** A few real artwork URLs from this category, shown as mini posters. */
  samples?: string[]
}

export function CategoryCard({ id, icon, count, samples = [] }: CategoryCardProps) {
  const navigate = useNavigate()
  const dictionary = useDictionary()
  const t = useT()
  const Icon = iconFor(icon)
  const label = (dictionary.categories as Record<string, string>)[id] ?? id
  const color = categoryColor(id)

  return (
    <button
      type="button"
      className="category-card"
      style={{ '--cat': color } as CSSProperties}
      onClick={() => navigate(`/category/${id}`)}
    >
      <span className="category-head">
        <span className="category-chip">
          <Icon size={15} />
        </span>
        <span className="category-label">{label}</span>
      </span>
      <span className="category-foot">
        {typeof count === 'number' ? (
          <span className="category-count">{t('categoryPage.count', { count })}</span>
        ) : (
          <span className="category-count" />
        )}
        {samples.length > 0 ? (
          <span className="category-thumbs">
            {samples.slice(0, 3).map((src, index) => (
              <img key={src} src={src} alt="" loading="lazy" style={{ zIndex: 3 - index }} />
            ))}
          </span>
        ) : null}
      </span>
      <span className="category-glow" />
    </button>
  )
}

interface CollectionCardProps {
  id: string
  icon: string
  count: number
  samples?: string[]
}

export function CollectionCard({ id, icon, count, samples = [] }: CollectionCardProps) {
  const navigate = useNavigate()
  const dictionary = useDictionary()
  const t = useT()
  const Icon = iconFor(icon)
  const label = (dictionary.collections as Record<string, string>)[id] ?? id

  return (
    <button
      type="button"
      className="category-card"
      style={{ '--cat': '#7c5cff' } as CSSProperties}
      onClick={() => navigate(`/collection/${id}`)}
    >
      <span className="category-head">
        <span className="category-chip">
          <Icon size={15} />
        </span>
        <span className="category-label">{label}</span>
      </span>
      <span className="category-foot">
        <span className="category-count">{t('collectionsPage.count', { count })}</span>
        {samples.length > 0 ? (
          <span className="category-thumbs">
            {samples.slice(0, 3).map((src, index) => (
              <img key={src} src={src} alt="" loading="lazy" style={{ zIndex: 3 - index }} />
            ))}
          </span>
        ) : null}
      </span>
      <span className="category-glow" />
    </button>
  )
}
