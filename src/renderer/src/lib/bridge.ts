import type { SourceApi } from '@shared/api'

/**
 * The preload bridge. The renderer never touches Node, the network or the file
 * system directly — every privileged action goes through this object.
 */
export const bridge: SourceApi = window.source

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) return error.message
  if (typeof error === 'string' && error.trim().length > 0) return error
  return fallback
}
