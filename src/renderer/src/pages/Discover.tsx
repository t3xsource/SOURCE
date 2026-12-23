import { useEffect } from 'react'
import { AlertTriangle, Compass, RefreshCw } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { CATEGORIES } from '@shared/categories'
import { CategoryCard, CollectionCard } from '../components/Cards'
import { EmptyState } from '../components/EmptyState'
import { FeaturedHero } from '../components/FeaturedHero'
import { PageHeader } from '../components/PageHeader'
import { SectionHeader } from '../components/SectionHeader'
import { SoftwareTile } from '../components/SoftwareTile'
import { useT } from '../lib/i18n'
import { useCatalogStore } from '../store/catalog'

const SECTION_TITLE: Record<string, string> = {
  trending: 'discover.trending',
  'new-releases': 'discover.newReleases',
  popular: 'discover.popular',
  'recently-added': 'discover.recentlyAdded',
  recommended: 'discover.recommended'
}

function RailSkeleton() {
  return (
    <div className="rail">
      {[0, 1, 2, 3, 4].map((key) => (
        <div key={key} className="skeleton" style={{ width: 232, height: 196, flex: 'none' }} />
      ))}
    </div>
  )
}

export function Discover() {
  const t = useT()
  const navigate = useNavigate()
  const home = useCatalogStore((state) => state.home)
  const homeError = useCatalogStore((state) => state.homeError)
  const homeLoading = useCatalogStore((state) => state.homeLoading)
  const loadHome = useCatalogStore((state) => state.loadHome)
  const categories = useCatalogStore((state) => state.categories)
  const loadCategories = useCatalogStore((state) => state.loadCategories)
  const collections = useCatalogStore((state) => state.collections)
  const loadCollections = useCatalogStore((state) => state.loadCollections)

  useEffect(() => {
    void loadHome()
    void loadCategories()
    void loadCollections()
  }, [loadHome, loadCategories, loadCollections])

  const infoFor = (id: string) => categories.find((entry) => entry.id === id) ?? null

  const samplesFor = (software: { artworkUrl: string | null; screenshots: string[] }[]): string[] => {
    const found: string[] = []
    for (const item of software) {
      const art = item.artworkUrl ?? item.screenshots[0] ?? null
      if (art && !found.includes(art)) found.push(art)
      if (found.length >= 3) break
    }
    return found
  }

  return (
    <div className="stack gap-4">
      <PageHeader title={t('discover.title')} subtitle={t('discover.subtitle')} />

      {homeLoading && !home ? (
        <div className="stack gap-24" style={{ marginTop: 20 }}>
          <div className="skeleton" style={{ height: 322 }} />
          <RailSkeleton />
        </div>
      ) : null}

      {homeError ? (
        <div className="notice danger" style={{ marginTop: 18 }}>
          <AlertTriangle size={15} />
          <div style={{ flex: 1 }}>
            <div>{homeError}</div>
            <button
              type="button"
              className="btn sm"
              style={{ marginTop: 10 }}
              onClick={() => void loadHome(true)}
            >
              <RefreshCw size={13} />
              {t('common.retry')}
            </button>
          </div>
        </div>
      ) : null}

      {home ? (
        <>
          {home.warnings.length > 0 ? (
            <div className="notice warn" style={{ marginTop: 18 }}>
              <AlertTriangle size={15} />
              <div>{home.warnings.join(' ')}</div>
            </div>
          ) : null}

          {!home.live ? (
            <div className="notice info" style={{ marginTop: 18 }}>
              <Compass size={15} />
              <div>{t('discover.offlineNote')}</div>
            </div>
          ) : (
            <div className="notice" style={{ marginTop: 18 }}>
              <Compass size={15} />
              <div>{t('discover.liveNote')}</div>
            </div>
          )}

          <div style={{ marginTop: 18 }}>
            <FeaturedHero items={home.featured} />
          </div>

          {home.sections.map((section) => (
            <section className="section" key={section.id}>
              <SectionHeader
                title={t(SECTION_TITLE[section.id] ?? section.id)}
                action={
                  section.id === 'trending'
                    ? { label: t('nav.trending'), onClick: () => navigate('/trending') }
                    : undefined
                }
              />
              {section.items.length === 0 ? (
                <EmptyState icon={Compass} title={t('search.noResults')} text={t('search.noResultsText')} />
              ) : (
                <div className="rail">
                  {section.items.map((software) => (
                    <SoftwareTile key={software.id} software={software} />
                  ))}
                </div>
              )}
            </section>
          ))}

          <section className="section">
            <SectionHeader title={t('discover.categories')} />
            <div className="rail">
              {CATEGORIES.map((category) => {
                const info = infoFor(category.id)
                return (
                  <CategoryCard
                    key={category.id}
                    id={category.id}
                    icon={category.icon}
                    count={info?.count ?? null}
                    samples={info?.samples ?? []}
                  />
                )
              })}
            </div>
          </section>

          {collections.length > 0 ? (
            <section className="section">
              <SectionHeader
                title={t('discover.collections')}
                action={{ label: t('collectionsPage.title'), onClick: () => navigate('/collections') }}
              />
              <div className="grid-auto">
                {collections.map((collection) => (
                  <CollectionCard
                    key={collection.id}
                    id={collection.id}
                    icon={collection.icon}
                    count={collection.items.length}
                    samples={samplesFor(collection.items)}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
