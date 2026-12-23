import type { SourceApi } from '@shared/api'

declare global {
  interface Window {
    /** The complete, typed bridge exposed by the preload script. */
    source: SourceApi
  }
}

export {}
