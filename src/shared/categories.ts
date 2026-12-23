import type { Category } from './types'

/**
 * Canonical category list from the SOURCE specification.
 * Ids are stable and used as translation keys; labels live in the i18n bundles.
 * Colours tint the category showcase cards so each section reads at a glance.
 */
export const CATEGORIES: Category[] = [
  { id: 'productivity', icon: 'check-square', color: '#3b82f6' },
  { id: 'development', icon: 'code', color: '#6366f1' },
  { id: 'ai-ml', icon: 'brain', color: '#a855f7' },
  { id: 'design-graphics', icon: 'pen-tool', color: '#ec4899' },
  { id: 'photography', icon: 'camera', color: '#f43f5e' },
  { id: 'video-audio', icon: 'film', color: '#f97316' },
  { id: 'system-utilities', icon: 'wrench', color: '#14b8a6' },
  { id: 'pc-optimization', icon: 'gauge', color: '#22c55e' },
  { id: 'security-privacy', icon: 'shield', color: '#0ea5e9' },
  { id: 'file-management', icon: 'folder-tree', color: '#eab308' },
  { id: 'internet-networking', icon: 'globe', color: '#06b6d4' },
  { id: 'gaming', icon: 'gamepad-2', color: '#8b5cf6' },
  { id: 'customization', icon: 'palette', color: '#d946ef' },
  { id: 'communication', icon: 'message-circle', color: '#84cc16' },
  { id: 'education', icon: 'graduation-cap', color: '#f59e0b' },
  { id: 'other', icon: 'shapes', color: '#64748b' }
]

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id)

export const isCategoryId = (value: string): boolean => CATEGORY_IDS.includes(value)

/** Accent colour for a category, falling back to a neutral slate. */
export function categoryColor(id: string): string {
  return CATEGORIES.find((category) => category.id === id)?.color ?? '#64748b'
}

/** Collections are curated groupings defined by SOURCE, not by upstream data. */
export const COLLECTIONS = [
  { id: 'windows-essentials', icon: 'monitor-check' },
  { id: 'creative-studio', icon: 'brush' },
  { id: 'developer-toolbox', icon: 'terminal' },
  { id: 'privacy-first', icon: 'lock' },
  { id: 'system-tuning', icon: 'sliders-horizontal' },
  { id: 'media-suite', icon: 'clapperboard' }
] as const

export type CollectionId = (typeof COLLECTIONS)[number]['id']
