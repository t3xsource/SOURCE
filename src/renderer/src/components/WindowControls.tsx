import { Minus, Square, X } from 'lucide-react'
import { bridge } from '../lib/bridge'
import { useT } from '../lib/i18n'

/** Native-feeling window buttons for the frameless frame. */
export function WindowControls() {
  const t = useT()
  return (
    <div className="window-controls">
      <button
        type="button"
        className="win-btn"
        title={t('window.minimize')}
        aria-label={t('window.minimize')}
        onClick={() => void bridge.window.minimize()}
      >
        <Minus size={15} />
      </button>
      <button
        type="button"
        className="win-btn"
        title={t('window.maximize')}
        aria-label={t('window.maximize')}
        onClick={() => void bridge.window.toggleMaximize()}
      >
        <Square size={11} />
      </button>
      <button
        type="button"
        className="win-btn danger"
        title={t('window.close')}
        aria-label={t('window.close')}
        onClick={() => void bridge.window.close()}
      >
        <X size={15} />
      </button>
    </div>
  )
}
