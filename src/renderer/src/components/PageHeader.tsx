import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  subtitle?: string | null
  actions?: ReactNode
  children?: ReactNode
}

/** The editorial heading that opens every page. */
export function PageHeader({ title, subtitle, actions, children }: PageHeaderProps) {
  return (
    <header className="page-head">
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 className="page-title">{title}</h1>
        {subtitle ? <p className="page-sub">{subtitle}</p> : null}
      </div>
      {actions ? <div className="hstack gap-8 wrap">{actions}</div> : null}
      {children}
    </header>
  )
}
