import { AlertTriangle, RefreshCw, TrendingUp } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SoftwareRow } from '../components/SoftwareTile'
import { bridge } from '../lib/bridge'
import { useAsync } from '../lib/hooks'
import { useT } from '../lib/i18n'

export function Trending() {
  const t = useT()
  const { data, error, loading, reload } = useAsync(() => bridge.catalog.trending(), [])

  return (
    <div className="stack gap-4">
      <PageHeader
        title={t('trending.title')}
        subtitle={t('trending.subtitle')}
        actions={
          <button type="button" className="btn" onClick={reload} disabled={loading}>
            <RefreshCw size={14} />
            {t('common.refresh')}
          </button>
        }
      />

      {data && !data.liveMode ? (
        <div className="notice warn" style={{ marginTop: 16 }}>
          <AlertTriangle size={15} />
          <div>
            <strong>{t('trending.offline')}</strong>
            <div style={{ marginTop: 4 }}>{t('trending.offlineNote')}</div>
          </div>
        </div>
      ) : null}

      {data && data.liveMode ? (
        <div className="notice good" style={{ marginTop: 16 }}>
          <TrendingUp size={15} />
          <div>{t('trending.live')}</div>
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
          <div style={{ flex: 1 }}>
            <div>{error}</div>
            <button type="button" className="btn sm" style={{ marginTop: 10 }} onClick={reload}>
              <RefreshCw size={13} />
              {t('common.retry')}
            </button>
          </div>
        </div>
      ) : null}

      <div className="section">
        {loading && !data ? (
          <div className="stack gap-8">
            {[0, 1, 2, 3, 4, 5].map((key) => (
              <div key={key} className="skeleton" style={{ height: 72 }} />
            ))}
          </div>
        ) : null}

        {data && data.items.length === 0 ? (
          <EmptyState icon={TrendingUp} title={t('trending.nothing')} text={t('trending.nothingText')} />
        ) : null}

        {data?.items.map((software) => (
          <SoftwareRow key={software.id} software={software} />
        ))}
      </div>
    </div>
  )
}
