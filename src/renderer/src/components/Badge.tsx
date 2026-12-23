import type { ReactNode } from 'react'
import clsx from 'clsx'
import { Shield, ShieldAlert, ShieldCheck } from 'lucide-react'
import type { VerificationStatus } from '@shared/types'
import { useT } from '../lib/i18n'

export type BadgeTone = 'neutral' | 'violet' | 'verified' | 'unverified' | 'flagged' | 'unofficial'

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={clsx('badge', tone)}>{children}</span>
}

const ICONS: Record<VerificationStatus, typeof Shield> = {
  verified: ShieldCheck,
  unverified: Shield,
  flagged: ShieldAlert
}

/** Verification is always stated plainly, never implied. */
export function VerificationBadge({ status, long = false }: { status: VerificationStatus; long?: boolean }) {
  const t = useT()
  const Icon = ICONS[status]
  const tone: BadgeTone = status === 'verified' ? 'verified' : status === 'flagged' ? 'flagged' : 'unverified'
  const key = long ? `verification.${status}Long` : `verification.${status}`
  return (
    <span className={clsx('badge', tone)}>
      <Icon size={11} />
      {t(key)}
    </span>
  )
}
