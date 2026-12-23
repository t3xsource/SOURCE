import { useState } from 'react'
import clsx from 'clsx'
import { initials, placeholderHue } from '../lib/format'

interface AppIconProps {
  name: string
  /** Real icon published by the upstream project, when one exists. */
  iconUrl?: string | null
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

/**
 * A project icon. SOURCE only ever shows the project's own icon; when none is
 * available it renders deterministic initials — never a fabricated logo.
 */
export function AppIcon({ name, iconUrl, size = 'md', className }: AppIconProps) {
  const [broken, setBroken] = useState(false)
  const showImage = Boolean(iconUrl) && !broken
  const hue = placeholderHue(name)

  return (
    <div
      className={clsx('app-icon', size !== 'md' && size, className)}
      style={
        showImage
          ? undefined
          : { background: `linear-gradient(150deg, hsl(${hue} 62% 33%), hsl(${(hue + 46) % 360} 55% 14%))` }
      }
      aria-hidden="true"
    >
      {showImage ? (
        <img src={iconUrl as string} alt="" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <span>{initials(name)}</span>
      )}
    </div>
  )
}
