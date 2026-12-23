import { AlertTriangle, Search as SearchIcon } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SoftwareRow } from '../components/SoftwareTile'
import { bridge } from '../lib/bridge'
import { useAsync } from '../lib/hooks'
import { useT } from '../lib/i18n'

/**
 * Search results. The query lives in the address bar and is edited from the
 * single search field in the top bar, so the page never renders a second one.
 */
export function SearchPage() {
  const t = useT()
  const [params] = useSearchParams()
  const query = (params.get('q') ?? '').trim()

  const { data, error, loading } = useAsync(
    () =>
      query.length === 0
        ? Promise.resolve({ items: [], total: 0, offset: 0, liveMode: false, warnings: [] as string[] })
        : bridge.catalog.query({ text: query, limit: 80 }),
    [query]
  )

  return (
    <div className="stack gap-4">
      <PageHeader
        title={query ? t('search.resultsFor', { query }) : t('search.title')}
        subtitle={data ? t('search.showing', { count: data.items.length, total: data.total }) : null}
      />

      {data && data.liveMode ? (
        <div className="notice info" style={{ marginTop: 14 }}>
          <SearchIcon size={15} />
          <div>{t('search.live')}</div>
        </div>
      ) : null}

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

        {!loading && query.length > 0 && data && data.items.length === 0 ? (
          <EmptyState icon={SearchIcon} title={t('search.noResults')} text={t('search.noResultsText')} />
        ) : null}

        {!loading && query.length === 0 ? (
          <EmptyState icon={SearchIcon} title={t('search.title')} text={t('search.hintTopBar')} />
        ) : null}

        {!loading ? data?.items.map((software) => <SoftwareRow key={software.id} software={software} />) : null}
      </div>
    </div>
  )
}
