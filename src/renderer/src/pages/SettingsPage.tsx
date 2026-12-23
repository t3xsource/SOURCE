import { useCallback, useEffect, useState } from 'react'
import clsx from 'clsx'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  FolderOpen,
  GitBranch,
  Globe,
  Info,
  Languages,
  Monitor,
  Palette,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { AIProviderKind, GitHubRateLimit, SecretsStatus, Settings, ThemeId } from '@shared/types'
import { ConfirmDialog } from '../components/Modal'
import { PageHeader } from '../components/PageHeader'
import { Select } from '../components/Select'
import { bridge } from '../lib/bridge'
import { formatBytes } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { LANGUAGES, useT } from '../lib/i18n'
import { useAIStore } from '../store/ai'
import { useSettingsStore } from '../store/settings'
import { notify } from '../store/toast'

const SECTIONS = [
  { id: 'general', labelKey: 'settings.sections.general', icon: SlidersHorizontal },
  { id: 'appearance', labelKey: 'settings.sections.appearance', icon: Palette },
  { id: 'language', labelKey: 'settings.sections.language', icon: Languages },
  { id: 'ai', labelKey: 'settings.sections.ai', icon: Sparkles },
  { id: 'github', labelKey: 'settings.sections.github', icon: GitBranch },
  { id: 'downloads', labelKey: 'settings.sections.downloads', icon: Download },
  { id: 'security', labelKey: 'settings.sections.security', icon: ShieldCheck },
  { id: 'application', labelKey: 'settings.sections.application', icon: Cpu },
  { id: 'admin', labelKey: 'settings.sections.admin', icon: Server }
] as const

type SectionId = (typeof SECTIONS)[number]['id']

interface SectionProps {
  settings: Settings
  update: (patch: Record<string, unknown>) => Promise<boolean>
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      className={clsx('switch', on && 'on')}
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
    />
  )
}

function ToggleRow({
  name,
  desc,
  on,
  onChange
}: {
  name: string
  desc?: string
  on: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="setting-row">
      <div className="setting-text">
        <div className="setting-name">{name}</div>
        {desc ? <div className="setting-desc">{desc}</div> : null}
      </div>
      <div className="setting-control">
        <Switch on={on} onChange={onChange} label={name} />
      </div>
    </div>
  )
}

export function SettingsPage() {
  const t = useT()
  const settings = useSettingsStore((state) => state.settings)
  const update = useSettingsStore((state) => state.update)
  const [section, setSection] = useState<SectionId>('general')

  if (!settings) return null

  return (
    <div className="stack gap-4">
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <div className="settings-layout" style={{ marginTop: 20 }}>
        <nav className="glass settings-nav" aria-label={t('settings.title')}>
          {SECTIONS.map((entry) => {
            const Icon = entry.icon
            return (
              <button
                key={entry.id}
                type="button"
                className={clsx('settings-nav-item', section === entry.id && 'active')}
                onClick={() => setSection(entry.id)}
              >
                <Icon size={16} />
                {t(entry.labelKey)}
              </button>
            )
          })}
        </nav>

        <div className="settings-body">
          {section === 'general' ? <GeneralSection settings={settings} update={update} /> : null}
          {section === 'appearance' ? <AppearanceSection settings={settings} update={update} /> : null}
          {section === 'language' ? <LanguageSection settings={settings} update={update} /> : null}
          {section === 'ai' ? <AiSection settings={settings} update={update} /> : null}
          {section === 'github' ? <GithubSection settings={settings} update={update} /> : null}
          {section === 'downloads' ? <DownloadsSection settings={settings} update={update} /> : null}
          {section === 'security' ? <SecuritySection settings={settings} update={update} /> : null}
          {section === 'application' ? <ApplicationSection settings={settings} update={update} /> : null}
          {section === 'admin' ? <AdminSection settings={settings} update={update} /> : null}
        </div>
      </div>
    </div>
  )
}

function GeneralSection({ settings, update }: SectionProps) {
  const t = useT()
  const g = settings.general
  return (
    <div className="glass" style={{ padding: '6px 22px' }}>
      <ToggleRow
        name={t('settings.general.startOnBoot')}
        desc={t('settings.general.startOnBootDesc')}
        on={g.startOnBoot}
        onChange={(value) => void update({ general: { startOnBoot: value } })}
      />
      <ToggleRow
        name={t('settings.general.minimizeToTray')}
        desc={t('settings.general.minimizeToTrayDesc')}
        on={g.minimizeToTray}
        onChange={(value) => void update({ general: { minimizeToTray: value } })}
      />
      <ToggleRow
        name={t('settings.general.launchMaximized')}
        desc={t('settings.general.launchMaximizedDesc')}
        on={g.launchMaximized}
        onChange={(value) => void update({ general: { launchMaximized: value } })}
      />
      <ToggleRow
        name={t('settings.general.restoreLastSection')}
        desc={t('settings.general.restoreLastSectionDesc')}
        on={g.restoreLastSection}
        onChange={(value) => void update({ general: { restoreLastSection: value } })}
      />
    </div>
  )
}

const THEMES: Array<{ id: ThemeId; labelKey: string; descKey: string }> = [
  { id: 'obsidian', labelKey: 'settings.appearance.obsidian', descKey: 'settings.appearance.obsidianDesc' },
  { id: 'midnight', labelKey: 'settings.appearance.midnight', descKey: 'settings.appearance.midnightDesc' },
  { id: 'graphite', labelKey: 'settings.appearance.graphite', descKey: 'settings.appearance.graphiteDesc' }
]

function AppearanceSection({ settings, update }: SectionProps) {
  const t = useT()
  const a = settings.appearance
  return (
    <div className="stack gap-4">
      <div className="glass" style={{ padding: 22 }}>
        <div className="setting-name">{t('settings.appearance.theme')}</div>
        <div className="setting-desc" style={{ marginBottom: 14 }}>
          {t('settings.appearance.themeDesc')}
        </div>
        <div className="grid-auto">
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className={clsx('card selectable', a.theme === theme.id && 'active')}
              onClick={() => void update({ appearance: { theme: theme.id } })}
            >
              <div className="hstack between">
                <span className="setting-name">{t(theme.labelKey)}</span>
                {a.theme === theme.id ? <CheckCircle2 size={15} /> : null}
              </div>
              <div className="setting-desc">{t(theme.descKey)}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="glass" style={{ padding: '6px 22px' }}>
        <ToggleRow
          name={t('settings.appearance.reduceMotion')}
          desc={t('settings.appearance.reduceMotionDesc')}
          on={a.reduceMotion}
          onChange={(value) => void update({ appearance: { reduceMotion: value } })}
        />
        <ToggleRow
          name={t('settings.appearance.compactMode')}
          desc={t('settings.appearance.compactModeDesc')}
          on={a.compactMode}
          onChange={(value) => void update({ appearance: { compactMode: value } })}
        />
        <ToggleRow
          name={t('settings.appearance.showArtwork')}
          desc={t('settings.appearance.showArtworkDesc')}
          on={a.showArtwork}
          onChange={(value) => void update({ appearance: { showArtwork: value } })}
        />
      </div>
    </div>
  )
}

function LanguageSection({ settings, update }: SectionProps) {
  const t = useT()
  return (
    <div className="glass" style={{ padding: 22 }}>
      <div className="setting-name">{t('settings.language.title')}</div>
      <div className="setting-desc" style={{ marginBottom: 16 }}>
        {t('settings.language.desc')}
      </div>
      <div className="grid-auto">
        {LANGUAGES.map((language) => (
          <button
            key={language.id}
            type="button"
            className={clsx('card selectable', settings.language === language.id && 'active')}
            onClick={() => void update({ language: language.id })}
          >
            <div className="hstack between">
              <span className="setting-name">{language.native}</span>
              {settings.language === language.id ? <CheckCircle2 size={15} /> : null}
            </div>
            <div className="setting-desc">{language.label}</div>
          </button>
        ))}
      </div>
      <div className="notice" style={{ marginTop: 18 }}>
        <Info size={15} />
        <div>{t('settings.language.note')}</div>
      </div>
    </div>
  )
}

const AI_PROVIDERS: Array<{ id: AIProviderKind; labelKey: string; descKey: string; icon: typeof Cpu }> = [
  { id: 'none', labelKey: 'settings.ai.none', descKey: 'settings.ai.noneDesc', icon: ShieldCheck },
  { id: 'ollama', labelKey: 'settings.ai.ollama', descKey: 'settings.ai.ollamaDesc', icon: Cpu },
  { id: 'cloud', labelKey: 'settings.ai.cloud', descKey: 'settings.ai.cloudDesc', icon: Globe }
]

function AiSection({ settings, update }: SectionProps) {
  const t = useT()
  const ai = settings.ai
  const status = useAIStore((state) => state.status)
  const ollama = useAIStore((state) => state.ollama)
  const catalogModels = useAIStore((state) => state.catalog)
  const loadCatalog = useAIStore((state) => state.loadCatalog)
  const refreshOllama = useAIStore((state) => state.refreshOllama)

  const { data: providers } = useAsync(() => bridge.ai.cloudProviders(), [])
  const [secrets, setSecrets] = useState<SecretsStatus | null>(null)
  const [keyInput, setKeyInput] = useState('')
  const [starting, setStarting] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [pulling, setPulling] = useState<{ model: string; percent: number | null; status: string } | null>(null)

  useEffect(() => {
    void bridge.secrets
      .status()
      .then(setSecrets)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    void loadCatalog()
  }, [loadCatalog])

  useEffect(() => {
    return bridge.ai.onOllamaPullProgress((progress) => {
      if (progress.status === 'success') {
        setPulling(null)
        void refreshOllama()
        return
      }
      setPulling({ model: progress.model, percent: progress.percent, status: progress.status })
    })
  }, [refreshOllama])

  const chooseProvider = async (id: AIProviderKind) => {
    await update({ ai: { provider: id } })
    if (id !== 'none') void refreshOllama()
  }

  const startOllama = async () => {
    setStarting(true)
    await bridge.ai.ollamaStart()
    await refreshOllama()
    setStarting(false)
  }

  const pullModel = async (model: string) => {
    setPulling({ model, percent: 0, status: 'starting' })
    const result = await bridge.ai.ollamaPull(model)
    if (!result.ok) {
      setPulling(null)
      notify({ kind: 'error', title: t('settings.ai.title'), text: result.error ?? t('errors.generic') })
    }
  }

  const deleteModel = async (model: string) => {
    const result = await bridge.ai.ollamaDelete(model)
    if (!result.ok) notify({ kind: 'error', title: t('settings.ai.title'), text: result.error ?? t('errors.generic') })
    await refreshOllama()
  }

  const provider = providers?.find((entry) => entry.id === ai.cloud.providerId) ?? providers?.[0] ?? null
  const installedNames = new Set((ollama?.models ?? []).map((model) => model.name))
  const keyStored = secrets?.cloudApiKey === ai.cloud.providerId
  const encryptionUnavailable = secrets?.encryptionAvailable === false

  const saveKey = async () => {
    const value = keyInput.trim()
    if (value.length === 0) return
    setSecrets(await bridge.secrets.setCloudKey(ai.cloud.providerId, value))
    setKeyInput('')
    notify({ kind: 'success', title: t('settings.ai.keyStored') })
  }

  const clearKey = async () => {
    setSecrets(await bridge.secrets.clearCloudKey(ai.cloud.providerId))
    notify({ kind: 'info', title: t('settings.ai.keyCleared') })
  }

  const runTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      setTestResult(await bridge.ai.test())
    } catch {
      setTestResult({ ok: false, message: t('settings.ai.testFailed') })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="stack gap-4">
      <div className="glass" style={{ padding: 22 }}>
        <div className="setting-name">{t('settings.ai.title')}</div>
        <div className="setting-desc" style={{ marginBottom: 16 }}>
          {t('settings.ai.desc')}
        </div>
        <div className="grid-auto">
          {AI_PROVIDERS.map((entry) => {
            const Icon = entry.icon
            return (
              <button
                key={entry.id}
                type="button"
                className={clsx('card selectable', ai.provider === entry.id && 'active')}
                onClick={() => void chooseProvider(entry.id)}
              >
                <div className="hstack gap-8">
                  <Icon size={15} />
                  <span className="setting-name">{t(entry.labelKey)}</span>
                  {ai.provider === entry.id ? <CheckCircle2 size={15} style={{ marginLeft: 'auto' }} /> : null}
                </div>
                <div className="setting-desc">{t(entry.descKey)}</div>
              </button>
            )
          })}
        </div>
      </div>

      {ai.provider === 'ollama' ? (
        <div className="glass" style={{ padding: 22 }}>
          <div className="hstack between wrap gap-8">
            <div>
              <div className="setting-name">{t('settings.ai.ollamaStatus')}</div>
              <div className="setting-desc">
                {ollama?.running
                  ? t('settings.ai.ollamaRunning', { version: ollama.version ?? '—' })
                  : ollama?.error
                    ? t('settings.ai.ollamaNotFound')
                    : t('settings.ai.ollamaStopped')}
              </div>
            </div>
            <div className="hstack gap-8">
              <button type="button" className="btn sm" onClick={() => void startOllama()} disabled={starting}>
                {starting ? <span className="spinner" /> : <RefreshCw size={13} />}
                {starting ? t('settings.ai.ollamaStarting') : t('settings.ai.ollamaStart')}
              </button>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => void bridge.system.openExternal('https://ollama.com/download')}
              >
                <ExternalLink size={13} />
                {t('settings.ai.ollamaInstall')}
              </button>
            </div>
          </div>

          <div className="divider" />

          <div className="setting-name" style={{ marginBottom: 10 }}>
            {t('settings.ai.installedModels')}
          </div>
          {(ollama?.models ?? []).length === 0 ? (
            <p className="setting-desc">{t('settings.ai.noModels')}</p>
          ) : (
            <div className="stack gap-8">
              {(ollama?.models ?? []).map((model) => (
                <div key={model.name} className="panel hstack between gap-8" style={{ padding: 12 }}>
                  <button
                    type="button"
                    className="hstack gap-8"
                    style={{ textAlign: 'left' }}
                    onClick={() => void update({ ai: { ollama: { model: model.name } } })}
                  >
                    {ai.ollama.model === model.name ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <Cpu size={14} />
                    )}
                    <span className="mono">{model.name}</span>
                    {model.parameterSize ? <span className="badge neutral">{model.parameterSize}</span> : null}
                  </button>
                  <div className="hstack gap-8">
                    <span className="faint" style={{ fontSize: 12 }}>
                      {formatBytes(model.sizeBytes)}
                    </span>
                    <button
                      type="button"
                      className="btn ghost icon sm"
                      title={t('settings.ai.deleteModel')}
                      aria-label={t('settings.ai.deleteModel')}
                      onClick={() => void deleteModel(model.name)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="setting-name" style={{ margin: '20px 0 10px' }}>
            {t('settings.ai.availableModels')}
          </div>
          <div className="stack gap-8">
            {catalogModels.map((model) => {
              const installed = installedNames.has(model.name)
              const active = pulling?.model === model.name
              return (
                <div key={model.name} className="panel" style={{ padding: 12 }}>
                  <div className="hstack between gap-8">
                    <div style={{ minWidth: 0 }}>
                      <div className="hstack gap-8 wrap">
                        <span className="mono">{model.name}</span>
                        {model.recommended ? <span className="badge violet">{t('settings.ai.recommended')}</span> : null}
                        {installed ? <span className="badge verified">✓</span> : null}
                      </div>
                      <div className="setting-desc">{model.description}</div>
                      <div className="faint" style={{ fontSize: 11.5, marginTop: 4 }}>
                        {t('settings.ai.size', { size: formatBytes(model.approxSizeBytes) })} ·{' '}
                        {t('settings.ai.needsRam', { ram: model.minRamGb })}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={installed || active}
                      onClick={() => void pullModel(model.name)}
                    >
                      {active ? <span className="spinner" /> : <Download size={13} />}
                      {active ? t('settings.ai.pulling') : t('settings.ai.pull')}
                    </button>
                  </div>
                  {active ? (
                    <div className="stack gap-8" style={{ marginTop: 10 }}>
                      <div className="faint" style={{ fontSize: 11.5 }}>
                        {pulling?.status}
                        {pulling?.percent !== null && pulling?.percent !== undefined
                          ? ` · ${Math.round(pulling.percent)}%`
                          : ''}
                      </div>
                      <div className="progress">
                        <span style={{ width: `${pulling?.percent ?? 0}%` }} />
                      </div>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>

          {status ? (
            <div className="notice" style={{ marginTop: 18 }}>
              <Info size={15} />
              <div>
                {t('settings.ai.status')}: {status.ready ? t('settings.ai.ready') : t('settings.ai.notReady')}
                {status.detail ? ` — ${status.detail}` : ''}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {ai.provider === 'cloud' ? (
        <div className="glass" style={{ padding: 22 }}>
          {encryptionUnavailable ? (
            <div className="notice warn" style={{ marginBottom: 16 }}>
              <AlertTriangle size={15} />
              <div>{t('settings.ai.encryptionUnavailable')}</div>
            </div>
          ) : null}

          <div className="field">
            <span className="field-label">{t('settings.ai.cloudProvider')}</span>
            <Select
              id="cloud-provider"
              ariaLabel={t('settings.ai.cloudProvider')}
              value={ai.cloud.providerId}
              options={(providers ?? []).map((entry) => ({ value: entry.id, label: entry.label }))}
              onChange={(next) => {
                const provider = (providers ?? []).find((entry) => entry.id === next)
                void update({
                  ai: { cloud: { providerId: next, model: provider?.defaultModel ?? ai.cloud.model } }
                })
              }}
            />
          </div>

          <div className="field" style={{ marginTop: 18 }}>
            <label className="field-label" htmlFor="cloud-key">
              {t('settings.ai.apiKey')}
            </label>
            <div className="hstack gap-8">
              <input
                id="cloud-key"
                className="input"
                type="password"
                value={keyInput}
                onChange={(event) => setKeyInput(event.target.value)}
                placeholder={keyStored ? '••••••••••••' : ''}
                spellCheck={false}
              />
              <button type="button" className="btn" onClick={() => void saveKey()} disabled={keyInput.trim().length === 0}>
                {t('settings.ai.saveKey')}
              </button>
              {keyStored ? (
                <button type="button" className="btn danger" onClick={() => void clearKey()}>
                  {t('settings.ai.clearKey')}
                </button>
              ) : null}
            </div>
            <span className="field-hint">
              {keyStored ? t('settings.ai.apiKeyStored', { provider: provider?.label ?? ai.cloud.providerId }) : t('settings.ai.apiKeyMissing')}
            </span>
          </div>

          {provider ? (
            <div className="hstack gap-8" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="section-more"
                onClick={() => void bridge.system.openExternal(provider.keyUrl)}
              >
                <ExternalLink size={13} />
                {t('settings.ai.getKey')}
              </button>
            </div>
          ) : null}

          <div className="field" style={{ marginTop: 18 }}>
            <span className="field-label">{t('settings.ai.cloudModel')}</span>
            <Select
              id="cloud-model"
              ariaLabel={t('settings.ai.cloudModel')}
              value={ai.cloud.model}
              options={(provider?.models ?? [ai.cloud.model]).map((model) => ({ value: model, label: model }))}
              onChange={(model) => void update({ ai: { cloud: { model } } })}
            />
          </div>

          <div className="hstack gap-8" style={{ marginTop: 18 }}>
            <button type="button" className="btn primary" onClick={() => void runTest()} disabled={testing || !keyStored}>
              {testing ? <span className="spinner" /> : <CheckCircle2 size={14} />}
              {testing ? t('settings.ai.testing') : t('settings.ai.test')}
            </button>
          </div>

          {testResult ? (
            <div className={clsx('notice', testResult.ok ? 'good' : 'danger')} style={{ marginTop: 14 }}>
              {testResult.ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              <div>
                <strong>{testResult.ok ? t('settings.ai.testOk') : t('settings.ai.testFailed')}</strong>
                {testResult.message ? <div style={{ marginTop: 4 }}>{testResult.message}</div> : null}
              </div>
            </div>
          ) : null}

          <div className="notice" style={{ marginTop: 18 }}>
            <ShieldCheck size={15} />
            <div>{t('settings.ai.privacyNote')}</div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function GithubSection(_props: SectionProps) {
  const t = useT()
  const [secrets, setSecrets] = useState<SecretsStatus | null>(null)
  const [rate, setRate] = useState<GitHubRateLimit | null>(null)
  const [tokenInput, setTokenInput] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const [status, limit] = await Promise.all([
      bridge.secrets.status().catch(() => null),
      bridge.github.rateLimit().catch(() => null)
    ])
    if (status) setSecrets(status)
    if (limit) setRate(limit)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const connected = secrets?.githubToken ?? false

  const saveToken = async () => {
    const value = tokenInput.trim()
    if (value.length === 0) return
    setBusy(true)
    try {
      setSecrets(await bridge.secrets.setGithubToken(value))
      setTokenInput('')
      await refresh()
      notify({ kind: 'success', title: t('settings.github.tokenSaved') })
    } finally {
      setBusy(false)
    }
  }

  const clearToken = async () => {
    setBusy(true)
    try {
      setSecrets(await bridge.secrets.setGithubToken(null))
      await refresh()
      notify({ kind: 'info', title: t('settings.github.tokenCleared') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack gap-4">
      <div className="glass" style={{ padding: 22 }}>
        <div className="hstack between wrap gap-8">
          <div className="hstack gap-8">
            <GitBranch size={16} />
            <span className="setting-name">{t('settings.github.status')}</span>
          </div>
          <span className={clsx('badge', connected ? 'verified' : 'neutral')}>
            {connected ? t('settings.github.connected') : t('settings.github.anonymous')}
          </span>
        </div>
        <div className="setting-desc" style={{ marginTop: 10 }}>
          {connected ? t('settings.github.connectedDesc') : t('settings.github.anonymousDesc')}
        </div>

        <dl className="kv" style={{ marginTop: 16 }}>
          <dt>{t('settings.github.requests')}</dt>
          <dd>{rate ? t('settings.github.remaining', { remaining: rate.remaining, limit: rate.limit }) : '—'}</dd>
          <dt>{t('settings.github.reset')}</dt>
          <dd>{rate?.resetAt ? new Date(rate.resetAt).toLocaleTimeString() : '—'}</dd>
        </dl>

        <button type="button" className="btn sm" style={{ marginTop: 16 }} onClick={() => void refresh()}>
          <RefreshCw size={13} />
          {t('settings.github.refresh')}
        </button>
      </div>

      <div className="glass" style={{ padding: 22 }}>
        <div className="setting-name">{t('settings.github.tokenTitle')}</div>
        <div className="setting-desc" style={{ marginBottom: 16 }}>
          {t('settings.github.tokenDesc')}
        </div>

        {secrets?.encryptionAvailable === false ? (
          <div className="notice warn" style={{ marginBottom: 16 }}>
            <AlertTriangle size={15} />
            <div>{t('settings.ai.encryptionUnavailable')}</div>
          </div>
        ) : null}

        <div className="field">
          <label className="field-label" htmlFor="github-token">
            {t('settings.github.token')}
          </label>
          <div className="hstack gap-8">
            <input
              id="github-token"
              className="input"
              type="password"
              value={tokenInput}
              onChange={(event) => setTokenInput(event.target.value)}
              placeholder={connected ? '••••••••••••' : 'ghp_…'}
              spellCheck={false}
              autoComplete="off"
            />
            <button
              type="button"
              className="btn"
              onClick={() => void saveToken()}
              disabled={busy || tokenInput.trim().length === 0}
            >
              {t('settings.github.saveToken')}
            </button>
            {connected ? (
              <button type="button" className="btn danger" onClick={() => void clearToken()} disabled={busy}>
                {t('settings.github.clearToken')}
              </button>
            ) : null}
          </div>
          <span className="field-hint">
            {connected ? t('settings.github.tokenStored') : t('settings.github.tokenMissing')}
          </span>
        </div>

        <div className="hstack gap-8" style={{ marginTop: 14 }}>
          <button
            type="button"
            className="section-more"
            onClick={() => void bridge.system.openExternal('https://github.com/settings/tokens')}
          >
            <ExternalLink size={13} />
            {t('settings.github.getToken')}
          </button>
        </div>

        <div className="notice" style={{ marginTop: 18 }}>
          <ShieldCheck size={15} />
          <div>{t('settings.github.privacyNote')}</div>
        </div>
      </div>
    </div>
  )
}

function DownloadsSection({ settings, update }: SectionProps) {
  const t = useT()
  const d = settings.downloads
  return (
    <div className="glass" style={{ padding: '6px 22px' }}>
      <div className="setting-row" style={{ alignItems: 'flex-start' }}>
        <div className="setting-text">
          <div className="setting-name">{t('settings.downloads.folder')}</div>
          <div className="setting-desc">{t('settings.downloads.folderDesc')}</div>
          <div className="mono" style={{ marginTop: 8 }}>
            {d.directory}
          </div>
        </div>
        <div className="setting-control">
          <button
            type="button"
            className="btn"
            onClick={() => void bridge.downloads.chooseDirectory()}
          >
            <FolderOpen size={14} />
            {t('settings.downloads.choose')}
          </button>
        </div>
      </div>

      <ToggleRow
        name={t('settings.downloads.askWhere')}
        desc={t('settings.downloads.askWhereDesc')}
        on={d.askWhereToSave}
        onChange={(value) => void update({ downloads: { askWhereToSave: value } })}
      />

      <div className="setting-row">
        <div className="setting-text">
          <div className="setting-name">{t('settings.downloads.maxConcurrent')}</div>
          <div className="setting-desc">{t('settings.downloads.maxConcurrentDesc')}</div>
        </div>
        <div className="setting-control">
          <Select
            ariaLabel={t('settings.downloads.maxConcurrent')}
            style={{ width: 96 }}
            value={String(d.maxConcurrent)}
            options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) }))}
            onChange={(value) => void update({ downloads: { maxConcurrent: Number(value) } })}
          />
        </div>
      </div>
    </div>
  )
}

function SecuritySection({ settings, update }: SectionProps) {
  const t = useT()
  const s = settings.security
  return (
    <div className="glass" style={{ padding: '6px 22px' }}>
      <ToggleRow
        name={t('settings.security.confirmUnverified')}
        desc={t('settings.security.confirmUnverifiedDesc')}
        on={s.confirmUnverifiedDownloads}
        onChange={(value) => void update({ security: { confirmUnverifiedDownloads: value } })}
      />
      <ToggleRow
        name={t('settings.security.warnOnFlagged')}
        desc={t('settings.security.warnOnFlaggedDesc')}
        on={s.warnOnFlagged}
        onChange={(value) => void update({ security: { warnOnFlagged: value } })}
      />
      <ToggleRow
        name={t('settings.security.showHashes')}
        desc={t('settings.security.showHashesDesc')}
        on={s.showHashesByDefault}
        onChange={(value) => void update({ security: { showHashesByDefault: value } })}
      />
      <div className="setting-row">
        <div className="notice" style={{ width: '100%' }}>
          <ShieldCheck size={15} />
          <div>{t('settings.security.notice')}</div>
        </div>
      </div>
    </div>
  )
}

function ApplicationSection(_props: SectionProps) {
  const t = useT()
  const reset = useSettingsStore((state) => state.reset)
  const { data: appInfo } = useAsync(() => bridge.system.appInfo(), [])
  const { data: systemInfo } = useAsync(() => bridge.system.info(), [])
  const { data: disk } = useAsync(() => bridge.system.diskInfo(), [])
  const [checking, setChecking] = useState(false)
  const [updateNote, setUpdateNote] = useState<string | null>(null)
  const [pendingReset, setPendingReset] = useState(false)

  const checkUpdate = async () => {
    setChecking(true)
    try {
      const result = await bridge.system.checkAppUpdate()
      setUpdateNote(result.available ? result.note : t('settings.application.upToDate'))
    } catch {
      setUpdateNote(t('errors.generic'))
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="stack gap-4">
      <div className="glass" style={{ padding: 22 }}>
        <div className="setting-name">{t('settings.application.about')}</div>
        <div className="setting-desc">{appInfo ? t('settings.application.version', { version: appInfo.version }) : '—'}</div>

        <dl className="kv" style={{ marginTop: 16 }}>
          <dt>{t('settings.application.electron')}</dt>
          <dd>{appInfo?.electron ?? '—'}</dd>
          <dt>{t('settings.application.chrome')}</dt>
          <dd>{appInfo?.chrome ?? '—'}</dd>
          <dt>{t('settings.application.node')}</dt>
          <dd>{appInfo?.node ?? '—'}</dd>
          <dt>{t('settings.application.platformLabel')}</dt>
          <dd>
            {appInfo ? `${appInfo.platform} · ${appInfo.arch}` : '—'}
          </dd>
          <dt>{t('settings.application.locale')}</dt>
          <dd>{appInfo?.locale ?? '—'}</dd>
          <dt>{t('settings.application.userData')}</dt>
          <dd className="mono">{appInfo?.userDataPath ?? '—'}</dd>
        </dl>

        <div className="hstack gap-8 wrap" style={{ marginTop: 18 }}>
          <button
            type="button"
            className="btn"
            onClick={() => appInfo && void bridge.system.openPath(appInfo.userDataPath)}
            disabled={!appInfo}
          >
            <FolderOpen size={14} />
            {t('settings.application.openDataFolder')}
          </button>
          <button type="button" className="btn" onClick={() => void checkUpdate()} disabled={checking}>
            {checking ? <span className="spinner" /> : <RefreshCw size={14} />}
            {checking ? t('settings.application.checking') : t('settings.application.checkUpdate')}
          </button>
        </div>
        {updateNote ? (
          <div className="notice" style={{ marginTop: 14 }}>
            <Info size={15} />
            <div>{updateNote}</div>
          </div>
        ) : null}
      </div>

      <div className="glass" style={{ padding: 22 }}>
        <div className="hstack gap-8">
          <Monitor size={15} />
          <span className="setting-name">{t('settings.application.systemInfo')}</span>
        </div>
        <dl className="kv" style={{ marginTop: 16 }}>
          <dt>{t('settings.application.cpu')}</dt>
          <dd>{systemInfo?.cpuModel ?? '—'}</dd>
          <dt>{t('settings.application.cores')}</dt>
          <dd>{systemInfo ? String(systemInfo.cpuCores) : '—'}</dd>
          <dt>{t('settings.application.memory')}</dt>
          <dd>{systemInfo ? formatBytes(systemInfo.totalRamBytes) : '—'}</dd>
          <dt>{t('settings.application.os')}</dt>
          <dd>{systemInfo ? `${systemInfo.os} ${systemInfo.osVersion}` : '—'}</dd>
          <dt>{t('settings.application.disk')}</dt>
          <dd>
            {disk ? t('downloads.free', { size: formatBytes(disk.freeBytes), total: formatBytes(disk.totalBytes) }) : '—'}
          </dd>
        </dl>
      </div>

      <div className="glass" style={{ padding: 22 }}>
        <div className="setting-name">{t('settings.application.resetSettings')}</div>
        <div className="setting-desc">{t('settings.application.resetSettingsDesc')}</div>
        <button type="button" className="btn danger" style={{ marginTop: 16 }} onClick={() => setPendingReset(true)}>
          <RotateCcw size={14} />
          {t('settings.application.resetSettings')}
        </button>
        <div className="notice" style={{ marginTop: 16 }}>
          <Info size={15} />
          <div>{t('settings.application.dataNote')}</div>
        </div>
      </div>

      {pendingReset ? (
        <ConfirmDialog
          title={t('settings.application.resetSettings')}
          text={t('settings.application.resetConfirm')}
          confirmLabel={t('common.reset')}
          cancelLabel={t('common.cancel')}
          danger
          onCancel={() => setPendingReset(false)}
          onConfirm={() => {
            setPendingReset(false)
            void reset()
            notify({ kind: 'success', title: t('settings.application.resetDone') })
          }}
        />
      ) : null}
    </div>
  )
}

function AdminSection({ settings, update }: SectionProps) {
  const t = useT()
  const navigate = useNavigate()
  return (
    <div className="glass" style={{ padding: '6px 22px' }}>
      <ToggleRow
        name={t('settings.admin.enable')}
        desc={t('settings.admin.enableDesc')}
        on={settings.adminMode}
        onChange={(value) => void update({ adminMode: value })}
      />
      <div className="setting-row">
        <div className="setting-text">
          <div className="setting-name">{t('settings.admin.title')}</div>
          <div className="setting-desc">{t('settings.admin.desc')}</div>
        </div>
        <div className="setting-control">
          <button type="button" className="btn" onClick={() => navigate('/admin')} disabled={!settings.adminMode}>
            <Server size={14} />
            {t('nav.admin')}
          </button>
        </div>
      </div>
    </div>
  )
}
