import { useCallback, useEffect, useState, type ComponentType } from 'react'
import {
  Cloud,
  Compass,
  Cpu,
  Download,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  Sparkles
} from 'lucide-react'
import clsx from 'clsx'
import type { AIProviderKind, GitHubRateLimit, SecretsStatus } from '@shared/types'
import { Logo } from '../components/Logo'
import { WindowControls } from '../components/WindowControls'
import { bridge } from '../lib/bridge'
import { LANGUAGES, useT } from '../lib/i18n'
import { useSettingsStore } from '../store/settings'
import { notify } from '../store/toast'

const STEPS = ['language', 'welcome', 'github', 'ai', 'security', 'finished'] as const

const FEATURES: Array<{ icon: ComponentType<{ size?: number | string }>; title: string; text: string }> = [
  { icon: Compass, title: 'onboarding.feature1Title', text: 'onboarding.feature1Text' },
  { icon: ShieldCheck, title: 'onboarding.feature2Title', text: 'onboarding.feature2Text' },
  { icon: Download, title: 'onboarding.feature3Title', text: 'onboarding.feature3Text' }
]

const AI_OPTIONS: Array<{ id: AIProviderKind; title: string; desc: string; icon: ComponentType<{ size?: number | string }> }> = [
  { id: 'none', title: 'onboarding.aiNone', desc: 'onboarding.aiNoneDesc', icon: Cpu },
  { id: 'ollama', title: 'onboarding.aiOllama', desc: 'onboarding.aiOllamaDesc', icon: Sparkles },
  { id: 'cloud', title: 'onboarding.aiCloud', desc: 'onboarding.aiCloudDesc', icon: Cloud }
]

const SECURITY_POINTS = [
  'onboarding.securityPoint1',
  'onboarding.securityPoint2',
  'onboarding.securityPoint3'
]

const GITHUB_STEPS = ['onboarding.githubStep1', 'onboarding.githubStep2', 'onboarding.githubStep3']

/** A miniature, animated preview of the real interface — built from the app's own design tokens. */
function AppPreview() {
  return (
    <div className="onb-window" aria-hidden="true">
      <span className="onb-glow" />
      <div className="onb-rail">
        <span className="onb-rail-logo" />
        <span className="onb-rail-item active" />
        <span className="onb-rail-item" />
        <span className="onb-rail-item" />
        <span className="onb-rail-item" style={{ width: '62%' }} />
      </div>
      <div className="onb-body">
        <div className="onb-bar">
          <span style={{ width: 44 }} />
          <span style={{ width: 74, marginLeft: 'auto' }} />
        </div>
        <div className="onb-cards">
          {[0, 1, 2].map((key) => (
            <div className="onb-card" key={key}>
              <span className="onb-card-thumb" />
              <span className="onb-card-line" />
              <span className="onb-card-line short" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

interface OptionProps {
  active: boolean
  title: string
  description?: string | null
  icon?: ComponentType<{ size?: number | string }>
  onClick: () => void
}

function Option({ active, title, description, icon: Icon, onClick }: OptionProps) {
  return (
    <button
      type="button"
      className={clsx('card selectable', active && 'active')}
      onClick={onClick}
      aria-pressed={active}
      style={{ display: 'flex', alignItems: 'flex-start', gap: 13 }}
    >
      {Icon ? (
        <span className="onb-option-icon">
          <Icon size={17} />
        </span>
      ) : null}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="setting-name" style={{ display: 'block' }}>
          {title}
        </span>
        {description ? <span className="setting-desc">{description}</span> : null}
      </span>
      <span
        className={clsx('switch', active && 'on')}
        aria-hidden="true"
        style={{ marginTop: 2, pointerEvents: 'none' }}
      />
    </button>
  )
}

/**
 * The GitHub step of the guided setup. It explains how to create a token, links
 * to the token page, stores the token in the OS keychain and shows the live
 * request allowance so the user leaves with a working, key-free-of-guesswork
 * configuration.
 */
function GitHubStep() {
  const t = useT()
  const [secrets, setSecrets] = useState<SecretsStatus | null>(null)
  const [rate, setRate] = useState<GitHubRateLimit | null>(null)
  const [token, setToken] = useState('')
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

  const save = async () => {
    const value = token.trim()
    if (value.length === 0) return
    setBusy(true)
    try {
      setSecrets(await bridge.secrets.setGithubToken(value))
      setToken('')
      await refresh()
      notify({ kind: 'success', title: t('onboarding.githubSaved') })
    } finally {
      setBusy(false)
    }
  }

  const clear = async () => {
    setBusy(true)
    try {
      setSecrets(await bridge.secrets.setGithubToken(null))
      await refresh()
      notify({ kind: 'info', title: t('onboarding.githubCleared') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="onb-eyebrow">{t('onboarding.welcomeEyebrow')}</div>
      <h1 className="page-title" style={{ fontSize: 25, marginTop: 6 }}>
        {t('onboarding.githubTitle')}
      </h1>
      <p className="page-sub">{t('onboarding.githubText')}</p>

      <div className="onb-status-row">
        <span className={clsx('conn-pill', connected && 'on')}>
          <span className="conn-dot" />
          {connected ? t('onboarding.githubConnected') : t('onboarding.githubAnonymous')}
        </span>
        {rate ? (
          <span className="onb-step-label">
            {t('onboarding.githubRemaining', { remaining: rate.remaining, limit: rate.limit })}
          </span>
        ) : null}
      </div>

      <div className="section-title" style={{ marginTop: 22, marginBottom: 12 }}>
        {t('onboarding.githubStepsTitle')}
      </div>
      <div className="step-list">
        {GITHUB_STEPS.map((key, index) => (
          <div className="step-item" key={key}>
            <span className="step-num">{index + 1}</span>
            <span className="step-text">{t(key)}</span>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="section-more"
        style={{ marginTop: 12 }}
        onClick={() => void bridge.system.openExternal('https://github.com/settings/tokens')}
      >
        <ExternalLink size={13} />
        {t('onboarding.githubOpen')}
      </button>

      <div className="field" style={{ marginTop: 18 }}>
        <label className="field-label" htmlFor="onboarding-token">
          {t('onboarding.githubToken')}
        </label>
        <div className="hstack gap-8">
          <input
            id="onboarding-token"
            className="input"
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder={t('onboarding.githubPlaceholder')}
            spellCheck={false}
            autoComplete="off"
          />
          <button
            type="button"
            className="btn primary"
            onClick={() => void save()}
            disabled={busy || token.trim().length === 0}
          >
            {busy ? <span className="spinner" /> : <KeyRound size={14} />}
            {busy ? t('onboarding.githubSaving') : t('onboarding.githubSave')}
          </button>
          {connected ? (
            <button type="button" className="btn danger" onClick={() => void clear()} disabled={busy}>
              {t('onboarding.githubClear')}
            </button>
          ) : null}
        </div>
        <span className="field-hint">
          {connected ? t('onboarding.githubConnectedDesc') : t('onboarding.githubAnonymousDesc')}
        </span>
      </div>

      <div className="notice" style={{ marginTop: 16 }}>
        <ShieldCheck size={15} />
        <div>{t('onboarding.githubPrivacy')}</div>
      </div>
    </>
  )
}

/** First-launch setup. Every step is optional and can be revisited in Settings. */
export function Onboarding() {
  const t = useT()
  const settings = useSettingsStore((state) => state.settings)
  const update = useSettingsStore((state) => state.update)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)

  if (!settings) return null

  const last = step === STEPS.length - 1
  const finish = async () => {
    setBusy(true)
    await update({ onboardingComplete: true })
  }

  const renderStep = () => {
    const current = STEPS[step]

    if (current === 'language') {
      return (
        <>
          <div className="onb-eyebrow">{t('onboarding.welcomeEyebrow')}</div>
          <h1 className="page-title" style={{ fontSize: 25, marginTop: 6 }}>
            {t('onboarding.languageTitle')}
          </h1>
          <p className="page-sub">{t('onboarding.languageText')}</p>
          <div className="stack gap-8" style={{ marginTop: 20 }}>
            {LANGUAGES.map((language) => (
              <Option
                key={language.id}
                active={settings.language === language.id}
                title={language.native}
                onClick={() => void update({ language: language.id })}
              />
            ))}
          </div>
        </>
      )
    }

    if (current === 'welcome') {
      return (
        <>
          <div className="onb-eyebrow">{t('onboarding.welcomeEyebrow')}</div>
          <h1 className="page-title" style={{ fontSize: 25, marginTop: 6 }}>
            {t('onboarding.welcomeTitle')}
          </h1>
          <p className="page-sub">{t('onboarding.welcomeText')}</p>
          <AppPreview />
          <div className="divider" />
          <div className="section-title" style={{ marginBottom: 13 }}>
            {t('onboarding.featuresTitle')}
          </div>
          <div className="stack gap-12">
            {FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <div className="onb-feature" key={feature.title}>
                  <span className="onb-feature-icon">
                    <Icon size={17} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="setting-name">{t(feature.title)}</div>
                    <div className="setting-desc">{t(feature.text)}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )
    }

    if (current === 'github') {
      return <GitHubStep />
    }

    if (current === 'ai') {
      return (
        <>
          <div className="onb-eyebrow">{t('onboarding.welcomeEyebrow')}</div>
          <h1 className="page-title" style={{ fontSize: 25, marginTop: 6 }}>
            {t('onboarding.aiTitle')}
          </h1>
          <p className="page-sub">{t('onboarding.aiText')}</p>
          <div className="stack gap-8" style={{ marginTop: 20 }}>
            {AI_OPTIONS.map((option) => (
              <Option
                key={option.id}
                active={settings.ai.provider === option.id}
                title={t(option.title)}
                description={t(option.desc)}
                icon={option.icon}
                onClick={() => void update({ ai: { provider: option.id } })}
              />
            ))}
          </div>
        </>
      )
    }

    if (current === 'security') {
      return (
        <>
          <div className="onb-eyebrow">{t('onboarding.welcomeEyebrow')}</div>
          <h1 className="page-title" style={{ fontSize: 25, marginTop: 6 }}>
            {t('onboarding.securityTitle')}
          </h1>
          <p className="page-sub">{t('onboarding.securityText')}</p>
          <div className="step-list" style={{ marginTop: 20 }}>
            {SECURITY_POINTS.map((key) => (
              <div className="onb-feature" key={key}>
                <span className="onb-feature-icon">
                  <ShieldCheck size={16} />
                </span>
                <div className="setting-desc" style={{ flex: 1, marginTop: 5 }}>
                  {t(key)}
                </div>
              </div>
            ))}
          </div>
        </>
      )
    }

    return (
      <>
        <div className="onb-eyebrow">{t('onboarding.welcomeEyebrow')}</div>
        <h1 className="page-title" style={{ fontSize: 25, marginTop: 6 }}>
          {t('onboarding.finishedTitle')}
        </h1>
        <p className="page-sub">{t('onboarding.finishedText')}</p>
        <AppPreview />
        <div className="notice info" style={{ marginTop: 18 }}>
          <Sparkles size={15} />
          <div>{t('onboarding.finishNote')}</div>
        </div>
      </>
    )
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="topbar" style={{ justifyContent: 'space-between' }}>
        <div className="hstack gap-12">
          <Logo size={24} />
          <span className="brand-name" style={{ fontSize: 15 }}>
            SOURCE
          </span>
        </div>
        <WindowControls />
      </div>

      <div className="scroll" style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '16px 24px 40px' }}>
        <div className="glass onb-shell" style={{ width: 'min(720px, 100%)', padding: 32 }}>
          <div className="onb-step" key={STEPS[step]}>
            {renderStep()}
          </div>

          <div className="hstack between wrap gap-12" style={{ marginTop: 28 }}>
            <div className="hstack gap-12">
              <div className="hstack" style={{ gap: 7 }}>
                {STEPS.map((key, index) => (
                  <span key={key} className={clsx('hero-dot', index === step && 'active')} aria-hidden="true" />
                ))}
              </div>
              <span className="onb-step-label">
                {t('onboarding.stepOf', { current: step + 1, total: STEPS.length })}
              </span>
            </div>
            <div className="hstack gap-8">
              {!last ? (
                <button type="button" className="btn ghost" onClick={() => void finish()} disabled={busy}>
                  {t('onboarding.skip')}
                </button>
              ) : null}
              {step > 0 ? (
                <button type="button" className="btn" onClick={() => setStep((value) => value - 1)} disabled={busy}>
                  {t('onboarding.back')}
                </button>
              ) : null}
              {last ? (
                <button type="button" className="btn primary" onClick={() => void finish()} disabled={busy}>
                  {busy ? <span className="spinner" /> : null}
                  {t('onboarding.finish')}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => setStep((value) => value + 1)}
                  disabled={busy}
                >
                  {t('onboarding.next')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
