import { z } from 'zod'

export const SETTINGS_KEYS = ['theme', 'trashRetentionDays', 'logLevel'] as const

export type SettingKey = (typeof SETTINGS_KEYS)[number]

export const settingKeySchema = z.enum(SETTINGS_KEYS)

export const settingValueSchemas = {
  theme: z.enum(['dark', 'light']),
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
