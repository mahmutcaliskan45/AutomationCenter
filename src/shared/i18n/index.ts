import type { Language } from '../schemas/settings'
import { en } from './en'
import { tr, type I18nKey } from './tr'

export type { I18nKey }

export type TranslationParams = Record<string, string | number>

export const dictionaries: Record<Language, Record<I18nKey, string>> = { tr, en }

const PLACEHOLDER_PATTERN = /\$\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g

/**
 * Sözlükten çeviri döndürür. `lang` verilmezse Türkçe kullanılır.
 * `${param}` yer tutucuları `params` ile değiştirilir; karşılığı olmayan yer
 * tutucu olduğu gibi bırakılır. Anahtar hedef sözlükte yoksa Türkçe değere
 * düşer ve konsola uyarı basar; o da yoksa anahtarın kendisi döner.
 */
export function t(key: I18nKey, params?: TranslationParams, lang: Language = 'tr'): string {
  const dictionary = dictionaries[lang] ?? tr
  let template: string | undefined = dictionary[key]

  if (template === undefined) {
    const fallback: string | undefined = tr[key]
    if (fallback === undefined) {
      console.warn(`[i18n] Bilinmeyen anahtar: ${String(key)}`)
      return String(key)
    }
    console.warn(`[i18n] Eksik çeviri: ${String(key)} (${lang}) — tr kullanılıyor`)
    template = fallback
  }

  if (!params) return template

  return template.replace(PLACEHOLDER_PATTERN, (match, name: string) => {
    const value = params[name]
    return value === undefined ? match : String(value)
  })
}
