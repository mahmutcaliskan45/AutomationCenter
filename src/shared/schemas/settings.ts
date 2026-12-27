import { z } from 'zod'

export const LANGUAGES = ['tr', 'en'] as const

export type Language = (typeof LANGUAGES)[number]

/**
 * Varsayılan dil. Testler ve registry değeri olmayan ortamlar Türkçe metinlere
 * güvenir; kurulumlu kullanıcıda ilk açılışta registry değeri yazılır.
 */
export const DEFAULT_LANGUAGE: Language = 'tr'

export const SETTINGS_KEYS = ['theme', 'language', 'trashRetentionDays', 'logLevel'] as const

export type SettingKey = (typeof SETTINGS_KEYS)[number]

export const settingKeySchema = z.enum(SETTINGS_KEYS)

/** Varsayılansız dil şeması: DB'de kayıt yokluğunu (undefined) 'tr' saymamak için. */
export const languageSchema = z.enum(LANGUAGES)

export const settingValueSchemas = {
  theme: z.enum(['dark', 'light']),
  language: languageSchema.default(DEFAULT_LANGUAGE),
  trashRetentionDays: z.number().int().min(1).max(365),
  logLevel: z.enum(['error', 'warn', 'info', 'debug'])
} as const satisfies Record<SettingKey, z.ZodType>

export type SettingValues = {
  [K in SettingKey]: z.infer<(typeof settingValueSchemas)[K]>
}

export const settingsSchema = z.object(settingValueSchemas)

export function isSettingKey(key: unknown): key is SettingKey {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(settingValueSchemas, key)
}
