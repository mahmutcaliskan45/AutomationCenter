import { useCallback } from 'react'

import { t as translate, type I18nKey, type TranslationParams } from '../../../shared/i18n'
import type { Language } from '../../../shared/schemas/settings'
import { useAppStore } from '@renderer/stores/app-store'

export type TranslateFn = (key: I18nKey, params?: TranslationParams) => string

export interface UseTranslationResult {
  t: TranslateFn
  language: Language
}

/**
 * Aktif dili store'dan okur ve dil değiştiğinde kimliği yenilenen bir `t`
 * döndürür; böylece `t`'ye bağımlı memo/effect'ler yeni dille yeniden çalışır.
 */
export function useTranslation(): UseTranslationResult {
  const language = useAppStore((state) => state.language)

  const t = useCallback<TranslateFn>((key, params) => translate(key, params, language), [language])

  return { t, language }
}
