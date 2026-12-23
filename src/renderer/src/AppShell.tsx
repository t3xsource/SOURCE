import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Search, X } from 'lucide-react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Sidebar } from './components/Sidebar'
import { WindowControls } from './components/WindowControls'
import { bridge } from './lib/bridge'
import { useT } from './lib/i18n'
import { isDetailRoute, sectionPath } from './lib/nav'
import { useSettingsStore } from './store/settings'

/** The frame every page lives inside: sidebar, top bar and scrolling content. */
export function AppShell() {
  const t = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const [query, setQuery] = useState('')
  const fieldRef = useRef<HTMLInputElement>(null)
  const settings = useSettingsStore((state) => state.settings)
  const restored = useRef(false)

  // The tray menu asks the window to move between sections.
  useEffect(() => {
    return bridge.window.onNavigate((section) => navigate(sectionPath(section)))
  }, [navigate])

  // Ctrl/Cmd+K focuses the one search field from anywhere in the app.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        fieldRef.current?.focus()
        fieldRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Reopen the section the user was last in, when they asked for that.
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    if (!settings?.general.restoreLastSection) return
    if (!settings.lastSection) return
    if (location.pathname !== '/discover') return
    navigate(sectionPath(settings.lastSection), { replace: true })
  }, [settings, location.pathname, navigate])

  // Keep the field in step when the query changes from anywhere else.
  useEffect(() => {
    if (location.pathname !== '/search') return
    const params = new URLSearchParams(location.search)
    setQuery(params.get('q') ?? '')
  }, [location.pathname, location.search])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const value = query.trim()
    navigate(value.length > 0 ? `/search?q=${encodeURIComponent(value)}` : '/search')
  }

  // `location.key` is "default" for the very first entry of the session, where
  // going back would leave the app instead of returning to a section.
  const goBack = () => {
    if (location.key === 'default') navigate('/discover')
    else navigate(-1)
  }

  return (
    <div className="app">
      <Sidebar />
      <div className="main">
        <div className="topbar">
          {isDetailRoute(location.pathname) ? (
            <button
              type="button"
              className="btn ghost icon sm"
              onClick={goBack}
              aria-label={t('common.back')}
              title={t('common.back')}
            >
              <ArrowLeft size={15} />
            </button>
          ) : null}
          <div className="topbar-actions">
            <form className="search" onSubmit={submit} role="search">
              <Search size={14} />
              <input
                ref={fieldRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('common.searchPlaceholder')}
                aria-label={t('search.title')}
                spellCheck={false}
              />
              {query.length > 0 ? (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setQuery('')}
                  aria-label={t('search.clear')}
                  title={t('search.clear')}
                >
                  <X size={12} />
                </button>
              ) : (
                <span className="search-kbd" aria-hidden="true">
                  Ctrl K
                </span>
              )}
            </form>
            <WindowControls />
          </div>
        </div>
        <div className="content scroll" key={location.pathname}>
          <div className="page-enter">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  )
}
