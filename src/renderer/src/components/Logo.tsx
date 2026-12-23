import logo from '../assets/source-logo.png'

/**
 * The SOURCE mark — the folded violet ribbon supplied as the brand artwork.
 * Rendered as an image so it keeps its real depth, sheen and gradient.
 */
export function Logo({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <img
      src={logo}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={className}
      style={{ width: size, height: size, objectFit: 'contain', display: 'block', flex: 'none' }}
    />
  )
}
