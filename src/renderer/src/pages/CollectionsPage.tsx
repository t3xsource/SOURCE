import { useEffect } from 'react'
import { Layers } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { CollectionCard } from '../components/Cards'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SectionHeader } from '../components/SectionHeader'
import { SoftwareTile } from '../components/SoftwareTile'
import { bridge } from '../lib/bridge'
import { useAsync } from '../lib/hooks'
import { useDictionary, useT } from '../lib/i18n'
import { useCatalogStore } from '../store/catalog'

export function CollectionsPage() {
  const t = useT()
  const navigate = useNavigate()
  const { data, loading } = useAsync(() => bridge.catalog.collections(), [])

  const collections = data ?? []

  return (
    <div className="stack gap-4">
      <PageHeader
        title={t('collectionsPage.title')}
        subtitle={t('collectionsPage.subtitle')}
        actions={
          <button type="button" className="btn ghost" onClick={() => navigate('/discover')}>
            {t('nav.discover')}
          </button>
        }
      />

      <div className="section">
        {loading ? (
          <div className="grid-auto">
            {[0, 1, 2, 3, 4, 5].map((key) => (
              <div key={key} className="skeleton" style={{ height: 72 }} />
            ))}
          </div>
        ) : (
          <div className="grid-auto">
            {collections.map((collection) => (
              <CollectionCard
                key={collection.id}
                id={collection.id}
                icon={collection.icon}
                count={collection.items.length}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export function CollectionPage() {
  const { id = '' } = useParams()
  const t = useT()
  const dictionary = useDictionary()
  const loadCollections = useCatalogStore((state) => state.loadCollections)

  useEffect(() => {
    void loadCollections()
  }, [loadCollections])

  const { data, loading } = useAsync(() => bridge.catalog.collections(), [id])
  const collection = (data ?? []).find((entry) => entry.id === id) ?? null
  const label = (dictionary.collections as Record<string, string>)[id] ?? id

  return (
    <div className="stack gap-4">
      <PageHeader
        title={label}
        subtitle={collection ? t('collectionsPage.count', { count: collection.items.length }) : null}
      />

      <div className="section">
        <SectionHeader title={t('discover.collections')} note={t('collectionsPage.subtitle')} />

        {loading ? (
          <div className="tile-grid">
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="skeleton" style={{ height: 210 }} />
            ))}
          </div>
        ) : null}

        {!loading && collection && collection.items.length === 0 ? (
          <EmptyState icon={Layers} title={t('collectionsPage.empty')} text={t('categoryPage.emptyText')} />
        ) : null}

        {!loading && !collection ? (
          <EmptyState icon={Layers} title={t('detail.notFound')} text={t('detail.notFoundText')} />
        ) : null}

        {collection && collection.items.length > 0 ? (
          <div className="tile-grid">
            {collection.items.map((software) => (
              <SoftwareTile key={software.id} software={software} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
