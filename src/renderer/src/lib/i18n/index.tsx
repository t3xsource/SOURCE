import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { Language } from '@shared/types'
import en, { type Dictionary } from './en'
import fr from './fr'

const dictionaries: Record<Language, Dictionary> = { en, fr }

export const LANGUAGES: Array<{ id: Language; label: string; native: string }> = [
  { id: 'en', label: 'English', native: 'English' },
  { id: 'fr', label: 'French', native: 'Français' }
]

export type TranslateVars = Record<string, string | number | null | undefined>

/** Resolves a dotted path such as `settings.ai.title` inside a dictionary. */
function resolve(language: Language, key: string): string | undefined {
  const walk = (source: unknown): unknown => {
    let current: unknown = source
    for (const part of key.split('.')) {
      if (typeof current !== 'object' || current === null) return undefined
      current = (current as Record<string, unknown>)[part]
    }
    return current
  }

  const value = walk(dictionaries[language])
  if (typeof value === 'string') return value
  const fallback = walk(dictionaries.en)
  return typeof fallback === 'string' ? fallback : undefined
}

export function translate(language: Language, key: string, vars?: TranslateVars): string {
  const template = resolve(language, key)
  if (template === undefined) return key
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = vars[name]
    return value === undefined || value === null ? `{${name}}` : String(value)
  })
}

const LanguageContext = createContext<Language>('en')

export function LanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
  return <LanguageContext.Provider value={language}>{children}</LanguageContext.Provider>
}

export function useLanguage(): Language {
  return useContext(LanguageContext)
}

/** Translation function bound to the active language. */
export function useT(): (key: string, vars?: TranslateVars) => string {
  const language = useLanguage()
  return useMemo(() => (key: string, vars?: TranslateVars) => translate(language, key, vars), [language])
}

/**
 * The raw dictionary, for cases where whole groups are indexed directly
 * (status labels, category names) rather than looked up one key at a time.
 */
export function useDictionary(): Dictionary {
  const language = useLanguage()
  return dictionaries[language]
}

export { en, fr }
