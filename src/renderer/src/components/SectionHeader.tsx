import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

interface SectionHeaderProps {
  title: string
  note?: string | null
  action?: { label: string; onClick: () => void }
  children?: ReactNode
}

export function SectionHeader({ title, note, action, children }: SectionHeaderProps) {
  return (
    <div className="section-head">
      <h2 className="section-title">{title}</h2>
      {note ? <span className="section-note">{note}</span> : null}
      {children}
      {action ? (
        <button type="button" className="section-more" onClick={action.onClick}>
          {action.label}
          <ChevronRight size={13} />
        </button>
      ) : null}
    </div>
  )
}
