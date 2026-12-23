import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useParams } from 'react-router-dom'
import type { CatalogQuery } from '@shared/types'
import { CATEGORIES, isCategoryId } from '@shared/categories'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SoftwareRow } from '../components/SoftwareTile'
import { iconFor } from '../lib/icons'
import { bridge } from '../lib/bridge'
import { useAsync } from '../lib/hooks'
import { useDictionary, useT } from '../lib/i18n'

const SORTS: Array<{ id: NonNullable<CatalogQuery['sort']>; key: string }> = [
  { id: 'relevance', key: 'categoryPage.sortRelevance' },
  { id: 'stars', key: 'categoryPage.sortStars' },
  { id: 'updated', key: 'categoryPage.sortUpdated' },
  { id: 'release', key: 'categoryPage.sortRelease' },
  { id: 'name', key: 'categoryPage.sortName' }
]

export function CategoryPage() {
  const { id = '' } = useParams()
  const t = useT()
  const dictionary = useDictionary()
  const [sort, setSort] = useState<NonNullable<CatalogQuery['sort']>>('relevance')
  const [officialOnly, setOfficialOnly] = useState(false)
  const [verifiedOnly, setVerifiedOnly] = useState(false)

  const valid = isCategoryId(id)
  const Icon = iconFor(CATEGORIES.find((entry) => entry.id === id)?.icon ?? 'shapes')

  const { data, error, loading } = useAsync(
    () =>
      valid
        ? bridge.catalog.query({
            categories: [id],
            sort,
            officialOnly,
            verification: verifiedOnly ? ['verified'] : undefined,
            limit: 120
          })
        : Promise.resolve(null),
    [id, valid, sort, officialOnly, verifiedOnly]
  )

  const label = (dictionary.categories as Record<string, string>)[id] ?? id

  return (
    <div className="stack gap-4">
      <PageHeader title={label} subtitle={data ? t('categoryPage.count', { count: data.total }) : null} />

      <div className="hstack gap-8 wrap" style={{ marginTop: 18 }}>
        <div className="tabs">
          {SORTS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`tab ${sort === entry.id ? 'active' : ''}`}
              onClick={() => setSort(entry.id)}
            >
              {t(entry.key)}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`chip ${officialOnly ? 'active' : ''}`}
          onClick={() => setOfficialOnly((value) => !value)}
        >
          {t('categoryPage.officialOnly')}
        </button>
        <button
          type="button"
          className={`chip ${verifiedOnly ? 'active' : ''}`}
          onClick={() => setVerifiedOnly((value) => !value)}
        >
          {t('categoryPage.verifiedOnly')}
        </button>
      </div>

      {data && data.warnings.length > 0 ? (
        <div className="notice warn" style={{ marginTop: 12 }}>
          <AlertTriangle size={15} />
          <div>{data.warnings.join(' ')}</div>
        </div>
      ) : null}

      {error ? (
        <div className="notice danger" style={{ marginTop: 16 }}>
          <AlertTriangle size={15} />
          <div>{error}</div>
        </div>
      ) : null}

      <div className="section">
        {loading ? (
          <div className="stack gap-8">
            {[0, 1, 2, 3, 4].map((key) => (
              <div key={key} className="skeleton" style={{ height: 72 }} />
            ))}
          </div>
        ) : null}

        {!loading && data && data.items.length === 0 ? (
          <EmptyState icon={Icon} title={t('categoryPage.empty')} text={t('categoryPage.emptyText')} />
        ) : null}

        {!loading ? data?.items.map((software) => <SoftwareRow key={software.id} software={software} />) : null}
      </div>
    </div>
  )
}
