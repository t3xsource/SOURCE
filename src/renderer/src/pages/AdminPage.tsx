import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, RotateCcw, Search, ShieldCheck, Trash2, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { AdminState, CatalogOverride, Software, VerificationStatus } from '@shared/types'
import { Badge } from '../components/Badge'
import { EmptyState } from '../components/EmptyState'
import { ConfirmDialog } from '../components/Modal'
import { PageHeader } from '../components/PageHeader'
import { SectionHeader } from '../components/SectionHeader'
import { Select } from '../components/Select'
import { bridge } from '../lib/bridge'
import { useAsync } from '../lib/hooks'
import { useT } from '../lib/i18n'
import { useSettingsStore } from '../store/settings'
import { notify } from '../store/toast'

const VERIFICATIONS: VerificationStatus[] = ['verified', 'unverified', 'flagged']

function fullNameOf(software: Software): string {
  return software.repository?.fullName ?? software.id.replace(/^gh:/, '')
}

export function AdminPage() {
  const t = useT()
  const navigate = useNavigate()
  const adminMode = useSettingsStore((state) => state.settings?.adminMode ?? false)
  const update = useSettingsStore((state) => state.update)

  const [admin, setAdmin] = useState<AdminState | null>(null)
  const [featuredQuery, setFeaturedQuery] = useState('')
  const [overrideQuery, setOverrideQuery] = useState('')
  const [pendingReset, setPendingReset] = useState(false)

  useEffect(() => {
    void bridge.admin
      .get()
      .then(setAdmin)
      .catch(() => undefined)
    return bridge.admin.onChanged((state) => setAdmin(state))
  }, [])

  const { data: catalog } = useAsync(() => bridge.catalog.query({ limit: 500 }), [])
  const all = useMemo(() => catalog?.items ?? [], [catalog])

  const byId = useMemo(() => {
    const map = new Map<string, Software>()
    for (const software of all) map.set(software.id, software)
    return map
  }, [all])

  const byFullName = useMemo(() => {
    const map = new Map<string, Software>()
    for (const software of all) map.set(fullNameOf(software), software)
    return map
  }, [all])

  if (!adminMode) {
    return (
      <div className="stack gap-4">
        <PageHeader title={t('settings.admin.title')} subtitle={t('settings.admin.desc')} />
        <EmptyState
          icon={ShieldCheck}
          title={t('settings.admin.title')}
          text={t('settings.admin.desc')}
          action={
            <button type="button" className="btn primary" onClick={() => void update({ adminMode: true })}>
              {t('settings.admin.enable')}
            </button>
          }
        />
      </div>
    )
  }

  const featured = admin?.featuredOrder ?? []
  const overrides = Object.values(admin?.overrides ?? {})

  const commitFeatured = async (order: string[]) => {
    try {
      setAdmin(await bridge.admin.setFeaturedOrder(order))
    } catch {
      notify({ kind: 'error', title: t('settings.admin.title'), text: t('errors.generic') })
    }
  }

  const commitOverride = async (id: string, patch: Partial<CatalogOverride> | null) => {
    try {
      setAdmin(await bridge.admin.setOverride(id, patch))
    } catch {
      notify({ kind: 'error', title: t('settings.admin.title'), text: t('errors.generic') })
    }
  }

  const addFeatured = (software: Software) => {
    const fullName = fullNameOf(software)
    if (featured.includes(fullName)) return
    void commitFeatured([...featured, fullName])
    setFeaturedQuery('')
  }

  const removeFeatured = (fullName: string) => {
    void commitFeatured(featured.filter((name) => name !== fullName))
  }

  const moveFeatured = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= featured.length) return
    const next = [...featured]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    void commitFeatured(next)
  }

  const resetAllOverrides = async () => {
    let state: AdminState | null = admin
    for (const override of overrides) {
      state = await bridge.admin.setOverride(override.id, null).catch(() => state)
    }
    if (state) setAdmin(state)
  }

  const featuredMatches = all.filter((software) => {
    const query = featuredQuery.trim().toLowerCase()
    if (query.length === 0) return false
    return (
      software.name.toLowerCase().includes(query) ||
      software.developer.toLowerCase().includes(query) ||
      fullNameOf(software).toLowerCase().includes(query)
    )
  })

  const overrideMatches = all.filter((software) => {
    const query = overrideQuery.trim().toLowerCase()
    if (query.length < 2) return false
    if (admin?.overrides[software.id]) return false
    return (
      software.name.toLowerCase().includes(query) ||
      software.developer.toLowerCase().includes(query) ||
      fullNameOf(software).toLowerCase().includes(query)
    )
  })

  return (
    <div className="stack gap-4">
      <PageHeader title={t('settings.admin.title')} subtitle={t('settings.admin.desc')} />

      <div className="detail-grid" style={{ marginTop: 20 }}>
        <div className="stack gap-4">
          <div className="glass" style={{ padding: 22 }}>
            <SectionHeader title={t('settings.admin.featuredOrder')} note={t('settings.admin.featuredOrderDesc')} />

            {featured.length === 0 ? (
              <p className="setting-desc">{t('settings.admin.noOverrides')}</p>
            ) : (
              <div className="stack gap-8">
                {featured.map((fullName, index) => {
                  const software = byFullName.get(fullName)
                  return (
                    <div key={fullName} className="panel hstack gap-12" style={{ padding: 12 }}>
                      <span className="badge violet">{index + 1}</span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="row-title">{software?.name ?? fullName}</div>
                        <div className="faint mono">{fullName}</div>
                      </div>
                      <div className="hstack gap-4">
                        <button
                          type="button"
                          className="btn ghost icon sm"
                          disabled={index === 0}
                          aria-label={t('common.edit')}
                          onClick={() => moveFeatured(index, -1)}
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn ghost icon sm"
                          disabled={index === featured.length - 1}
                          aria-label={t('common.edit')}
                          onClick={() => moveFeatured(index, 1)}
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn ghost icon sm"
                          aria-label={t('common.remove')}
                          title={t('common.remove')}
                          onClick={() => removeFeatured(fullName)}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="field" style={{ marginTop: 16 }}>
              <div className="search" style={{ width: '100%', minWidth: 0 }}>
                <Search size={14} />
                <input
                  value={featuredQuery}
                  onChange={(event) => setFeaturedQuery(event.target.value)}
                  placeholder={t('settings.admin.searchToAdd')}
                />
              </div>
            </div>

            {featuredMatches.length > 0 ? (
              <div className="stack gap-4" style={{ marginTop: 10 }}>
                {featuredMatches.slice(0, 8).map((software) => (
                  <button
                    key={software.id}
                    type="button"
                    className="row-item"
                    style={{ width: '100%' }}
                    onClick={() => addFeatured(software)}
                  >
                    <div className="row-main">
                      <div className="row-title">{software.name}</div>
                      <div className="row-sub">{fullNameOf(software)}</div>
                    </div>
                    <Plus size={15} />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="glass" style={{ padding: 22 }}>
            <SectionHeader
              title={t('settings.admin.overrides')}
              action={
                overrides.length > 0
                  ? { label: t('settings.admin.resetAll'), onClick: () => setPendingReset(true) }
                  : undefined
              }
            />

            {overrides.length === 0 ? (
              <p className="setting-desc">{t('settings.admin.noOverrides')}</p>
            ) : (
              <div className="stack gap-8">
                {overrides.map((override) => {
                  const software = byId.get(override.id)
                  return (
                    <div key={override.id} className="panel" style={{ padding: 14 }}>
                      <div className="hstack between wrap gap-8">
                        <div style={{ minWidth: 0 }}>
                          <div className="row-title">{software?.name ?? override.id}</div>
                          <div className="faint mono">{override.id}</div>
                        </div>
                        <button
                          type="button"
                          className="btn ghost icon sm"
                          aria-label={t('common.remove')}
                          title={t('common.remove')}
                          onClick={() => void commitOverride(override.id, null)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      <div className="hstack gap-12 wrap" style={{ marginTop: 12 }}>
                        <label className="hstack gap-8">
                          <span className="field-label">{t('settings.admin.hidden')}</span>
                          <Select
                            ariaLabel={t('settings.admin.hidden')}
                            style={{ width: 150 }}
                            value={override.hidden ? 'hidden' : 'visible'}
                            options={[
                              { value: 'visible', label: t('settings.admin.unhide') },
                              { value: 'hidden', label: t('settings.admin.hide') }
                            ]}
                            onChange={(value) => void commitOverride(override.id, { hidden: value === 'hidden' })}
                          />
                        </label>

                        <label className="hstack gap-8">
                          <span className="field-label">{t('settings.admin.verification')}</span>
                          <Select
                            ariaLabel={t('settings.admin.verification')}
                            style={{ width: 170 }}
                            value={override.verification ?? software?.verification ?? 'unverified'}
                            options={VERIFICATIONS.map((status) => ({
                              value: status,
                              label: t(`verification.${status}`)
                            }))}
                            onChange={(value) =>
                              void commitOverride(override.id, { verification: value as VerificationStatus })
                            }
                          />
                        </label>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="field" style={{ marginTop: 16 }}>
              <div className="search" style={{ width: '100%', minWidth: 0 }}>
                <Search size={14} />
                <input
                  value={overrideQuery}
                  onChange={(event) => setOverrideQuery(event.target.value)}
                  placeholder={t('settings.admin.searchToAdd')}
                />
              </div>
            </div>

            {overrideMatches.length > 0 ? (
              <div className="stack gap-4" style={{ marginTop: 10 }}>
                {overrideMatches.slice(0, 8).map((software) => (
                  <button
                    key={software.id}
                    type="button"
                    className="row-item"
                    style={{ width: '100%' }}
                    onClick={() => {
                      void commitOverride(software.id, {})
                      setOverrideQuery('')
                    }}
                  >
                    <div className="row-main">
                      <div className="row-title">{software.name}</div>
                      <div className="row-sub">{fullNameOf(software)}</div>
                    </div>
                    <Badge tone="neutral">{t('common.add')}</Badge>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <aside className="detail-side">
          <div className="glass" style={{ padding: 20 }}>
            <div className="hstack gap-8">
              <ShieldCheck size={15} />
              <span className="setting-name">{t('settings.admin.title')}</span>
            </div>
            <p className="setting-desc" style={{ marginTop: 10 }}>
              {t('settings.admin.desc')}
            </p>
            <div className="divider" />
            <div className="hstack between">
              <span className="faint">{t('settings.admin.featuredOrder')}</span>
              <span className="mono">{featured.length}</span>
            </div>
            <div className="hstack between" style={{ marginTop: 8 }}>
              <span className="faint">{t('settings.admin.overrides')}</span>
              <span className="mono">{overrides.length}</span>
            </div>
            <div className="divider" />
            <button type="button" className="btn" style={{ width: '100%' }} onClick={() => navigate('/settings')}>
              <RotateCcw size={14} />
              {t('nav.settings')}
            </button>
          </div>
        </aside>
      </div>

      {pendingReset ? (
        <ConfirmDialog
          title={t('settings.admin.resetAll')}
          text={t('settings.admin.resetAllConfirm')}
          confirmLabel={t('common.reset')}
          cancelLabel={t('common.cancel')}
          danger
          onCancel={() => setPendingReset(false)}
          onConfirm={() => {
            setPendingReset(false)
            void resetAllOverrides()
          }}
        />
      ) : null}
    </div>
  )
}
