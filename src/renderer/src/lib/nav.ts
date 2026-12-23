/** Maps a stored section identifier to its route. */
export const SECTION_PATHS: Record<string, string> = {
  discover: '/discover',
  trending: '/trending',
  finder: '/finder',
  library: '/library',
  settings: '/settings',
  admin: '/admin'
}

export function sectionPath(section: string | null | undefined): string {
  if (!section) return '/discover'
  return SECTION_PATHS[section] ?? '/discover'
}

/** Routes that render a detail view and therefore offer a back button. */
export function isDetailRoute(pathname: string): boolean {
  return /^\/(software|category|collection)\//.test(pathname)
}
