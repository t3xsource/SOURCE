import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './AppShell'
import { ToastHost } from './components/ToastHost'
import { Logo } from './components/Logo'
import { LanguageProvider } from './lib/i18n'
import { AdminPage } from './pages/AdminPage'
import { CategoryPage } from './pages/CategoryPage'
import { CollectionPage, CollectionsPage } from './pages/CollectionsPage'
import { Discover } from './pages/Discover'
import { Finder } from './pages/Finder'
import { Library } from './pages/Library'
import { Onboarding } from './pages/Onboarding'
import { SearchPage } from './pages/SearchPage'
import { SettingsPage } from './pages/SettingsPage'
import { SoftwareDetail } from './pages/SoftwareDetail'
import { Trending } from './pages/Trending'
import { useAIStore } from './store/ai'
import { useDownloadsStore } from './store/downloads'
import { useLibraryStore } from './store/library'
import { useSettingsStore } from './store/settings'

export function App() {
  const settings = useSettingsStore((state) => state.settings)
  const loading = useSettingsStore((state) => state.loading)
  const loadSettings = useSettingsStore((state) => state.load)

  const loadLibrary = useLibraryStore((state) => state.load)
  const loadDownloads = useDownloadsStore((state) => state.load)
  const loadAI = useAIStore((state) => state.load)

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  const ready = settings !== null

  useEffect(() => {
    if (!ready) return
    void loadLibrary()
    void loadDownloads()
    void loadAI()
  }, [ready, loadLibrary, loadDownloads, loadAI])

  if (loading) {
    return (
      <div className="hstack gap-12" style={{ height: '100%', justifyContent: 'center' }}>
        <Logo size={34} />
        <span className="spinner" />
      </div>
    )
  }

  if (!settings) {
    return (
      <div className="hstack" style={{ height: '100%', justifyContent: 'center' }}>
        <div className="empty" style={{ maxWidth: 460 }}>
          <div className="empty-title">SOURCE</div>
          <p className="empty-text">
            Settings could not be read from this computer. Restart SOURCE and try again.
          </p>
        </div>
      </div>
    )
  }

  return (
    <LanguageProvider language={settings.language}>
      <ToastHost />
      {settings.onboardingComplete ? (
        <HashRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<Navigate to="/discover" replace />} />
              <Route path="discover" element={<Discover />} />
              <Route path="trending" element={<Trending />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="collections" element={<CollectionsPage />} />
              <Route path="collection/:id" element={<CollectionPage />} />
              <Route path="category/:id" element={<CategoryPage />} />
              <Route path="software/:id" element={<SoftwareDetail />} />
              <Route path="finder" element={<Finder />} />
              <Route path="library" element={<Library />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="admin" element={<AdminPage />} />
              <Route path="*" element={<Navigate to="/discover" replace />} />
            </Route>
          </Routes>
        </HashRouter>
      ) : (
        <Onboarding />
      )}
    </LanguageProvider>
  )
}
