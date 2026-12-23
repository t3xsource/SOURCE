import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertTriangle, Info, RefreshCw, Send, SlidersHorizontal, Square } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { FinderProgress, FinderResult, Software } from '@shared/types'
import { PageHeader } from '../components/PageHeader'
import { Logo } from '../components/Logo'
import { SoftwareTile } from '../components/SoftwareTile'
import { bridge, errorMessage } from '../lib/bridge'
import { useT } from '../lib/i18n'
import { notify } from '../store/toast'
import { useAIStore } from '../store/ai'

const EXAMPLES = ['finder.example1', 'finder.example2', 'finder.example3', 'finder.example4']

interface MatchView {
  software: Software
  reason: string
}

interface Turn {
  question: string
  result: FinderResult
  matches: MatchView[]
}

export function Finder() {
  const t = useT()
  const navigate = useNavigate()
  const aiStatus = useAIStore((state) => state.status)

  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState<FinderProgress['stage'] | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const lastTurnRef = useRef<HTMLElement | null>(null)
  const previousCount = useRef(0)

  useEffect(() => {
    return bridge.ai.onFinderProgress((progress) => {
      setStage(progress.stage === 'done' ? null : progress.stage)
    })
  }, [])

  // From the second question on, the newest answer is followed with a smooth
  // slide: otherwise it lands below the fold and looks like nothing happened.
  useEffect(() => {
    if (turns.length >= 2 && turns.length !== previousCount.current) {
      lastTurnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    previousCount.current = turns.length
  }, [turns.length])

  // A request can run for a while on a large local model, so the interface
  // shows how long it has been working instead of leaving a silent spinner.
  useEffect(() => {
    if (!busy) return
    const started = Date.now()
    setElapsed(0)
    const timer = window.setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 500)
    return () => window.clearInterval(timer)
  }, [busy])

  const ask = async (question: string) => {
    const value = question.trim()
    if (value.length === 0 || busy) return
    setBusy(true)
    setStage('catalog')
    try {
      const history = turns.flatMap((turn) => [
        { role: 'user' as const, content: turn.question },
        { role: 'assistant' as const, content: turn.result.answer }
      ])
      const result = await bridge.ai.finderAsk({ question: value, history })
      // The user pressed Stop: nothing to show, and the typed question is kept
      // so they can send it again.
      if (result.cancelled) return
      const matches = (
        await Promise.all(
          result.matches.map(async (match) => {
            const software = await bridge.catalog.get(match.softwareId)
            return software ? { software, reason: match.reason } : null
          })
        )
      ).filter((entry): entry is MatchView => entry !== null)
      setTurns((previous) => [...previous, { question: value, result, matches }])
      setText('')
    } catch (error) {
      notify({ kind: 'error', title: t('meta.appName'), text: errorMessage(error, t('errors.aiUnavailable')) })
    } finally {
      setBusy(false)
      setStage(null)
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void ask(text)
  }

  const stop = () => {
    void bridge.ai.finderCancel()
  }

  const aiOff = aiStatus?.provider === 'none'

  return (
    <div className="stack gap-4">
      <PageHeader
        title={t('finder.title')}
        subtitle={t('finder.subtitle')}
        actions={
          <>
            {turns.length > 0 ? (
              <button type="button" className="btn" onClick={() => setTurns([])} disabled={busy}>
                <RefreshCw size={14} />
                {t('finder.clear')}
              </button>
            ) : null}
            {aiOff ? (
              <button type="button" className="btn" onClick={() => navigate('/settings')}>
                <SlidersHorizontal size={14} />
                {t('finder.configure')}
              </button>
            ) : null}
          </>
        }
      />

      {aiOff ? (
        <div className="notice info" style={{ marginTop: 16 }}>
          <Info size={15} />
          <div>
            <strong>{t('finder.aiOffTitle')}</strong>
            <div style={{ marginTop: 4 }}>{t('finder.aiOffText')}</div>
          </div>
        </div>
      ) : null}

      <form className="hstack gap-8" style={{ marginTop: 18 }} onSubmit={submit}>
        <div className="search" style={{ flex: 1, height: 46, minWidth: 0 }}>
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t('finder.placeholder')}
            aria-label={t('finder.title')}
          />
        </div>
        {busy ? (
          <button type="button" className="btn" onClick={stop}>
            <Square size={13} />
            {t('finder.stop')}
          </button>
        ) : (
          <button type="submit" className="btn primary" disabled={text.trim().length === 0}>
            <Send size={14} />
            {t('finder.ask')}
          </button>
        )}
      </form>

      {busy ? (
        <div className="hstack gap-8 faint wrap" style={{ marginTop: 12, fontSize: 12.5 }}>
          <span className="spinner" />
          {stage ? t(`finder.progress.${stage}`) : t('finder.thinking')}
          <span>·</span>
          {t('finder.elapsed', { seconds: elapsed })}
          {elapsed >= 25 ? <span>· {t('finder.slowHint')}</span> : null}
        </div>
      ) : null}

      {turns.length === 0 && !busy ? (
        <section className="section">
          <div className="field-label" style={{ marginBottom: 10 }}>
            {t('finder.examples')}
          </div>
          <div className="finder-examples">
            {EXAMPLES.map((key) => (
              <button key={key} type="button" className="finder-example" onClick={() => void ask(t(key))}>
                <span>{t(key)}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {turns.map((turn, index) => (
        <section
          className="section"
          key={`${turn.question}-${index}`}
          ref={index === turns.length - 1 ? lastTurnRef : undefined}
        >
          <div className="panel" style={{ padding: '12px 15px' }}>
            <div className="field-label" style={{ marginBottom: 6 }}>
              {t('finder.you')}
            </div>
            <div className="prose">{turn.question}</div>
          </div>

          <div className="glass" style={{ padding: 20, marginTop: 12 }}>
            <div className="hstack between wrap gap-8" style={{ marginBottom: 12 }}>
              <span className="assistant-mark">
                <Logo size={15} />
              </span>
              <span className="faint" style={{ fontSize: 12 }}>
                {turn.result.weak ? (
                  t('finder.lowConfidence')
                ) : (
                  <>
                    {turn.result.aiGenerated ? t('finder.aiGenerated') : t('finder.localRanked')}
                    {' · '}
                    {t('finder.considered', { count: turn.result.considered })}
                  </>
                )}
              </span>
            </div>

            {turn.result.answer.trim().length > 0 ? (
              <p className="prose">{turn.result.answer}</p>
            ) : null}

            {turn.result.aiNotice ? (
              <div className="notice warn" style={{ marginTop: 12 }}>
                <AlertTriangle size={14} />
                <div>
                  <strong>{t('finder.aiFailedTitle')}</strong>
                  <div style={{ marginTop: 4 }}>{turn.result.aiNotice}</div>
                  <button
                    type="button"
                    className="btn sm"
                    style={{ marginTop: 10 }}
                    onClick={() => navigate('/settings')}
                  >
                    <SlidersHorizontal size={13} />
                    {t('finder.configure')}
                  </button>
                </div>
              </div>
            ) : null}

            {turn.result.catalogEmptyNotice ? (
              <div className="notice warn" style={{ marginTop: 12 }}>
                <Info size={14} />
                <div>{turn.result.catalogEmptyNotice}</div>
              </div>
            ) : null}

            {turn.matches.length > 0 ? (
              <>
                <div className="divider" />
                <div className="field-label" style={{ marginBottom: 10 }}>
                  {turn.result.weak ? t('finder.closest') : t('finder.matched')}
                </div>
                <div className="grid-auto">
                  {turn.matches.map((match) => (
                    <SoftwareTile
                      key={match.software.id}
                      software={match.software}
                      reason={match.reason}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="notice info" style={{ marginTop: 14 }}>
                <Info size={15} />
                <div>
                  <strong>{t('finder.noMatches')}</strong>
                  <div style={{ marginTop: 4 }}>{t('finder.noMatchesText')}</div>
                  <button
                    type="button"
                    className="btn sm"
                    style={{ marginTop: 10 }}
                    onClick={() => navigate('/discover')}
                  >
                    {t('nav.discover')}
                  </button>
                </div>
              </div>
            )}

            {turn.result.suggestions.length > 0 ? (
              <div style={{ marginTop: 14 }}>
                <div className="field-label" style={{ marginBottom: 8 }}>
                  {t('finder.suggestions')}
                </div>
                <div className="chip-row">
                  {turn.result.suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      className="chip"
                      onClick={() => void ask(suggestion)}
                      disabled={busy}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      ))}
    </div>
  )
}
