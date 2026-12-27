import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type DbHandle } from '../db/client'
import { settings as settingsTable } from '../db/schema'
import { createSettingsRepo, type SettingsRepo } from '../repositories/settingsRepo'
import {
  settingKeySchema,
  settingValueSchemas,
  settingsSchema
} from '../../shared/schemas/settings'

describe('settingsRepo', () => {
  let handle: DbHandle
  let repo: SettingsRepo

  beforeEach(() => {
    handle = createDb(':memory:')
    repo = createSettingsRepo(handle.db)
  })

  afterEach(() => {
    handle.close()
  })

  it('get bilinmeyen anahtar için undefined döner', () => {
    expect(repo.get('theme')).toBeUndefined()
  })

  it('set/get round-trip: string, number, boolean ve nesne', () => {
    repo.set('theme', 'dark')
    repo.set('trashRetentionDays', 30)
    repo.set('logLevel', 'info')
    repo.set('customFlag', true)
    repo.set('customObject', { nested: [1, 'a', null], ok: true })

    expect(repo.get<string>('theme')).toBe('dark')
    expect(repo.get<number>('trashRetentionDays')).toBe(30)
    expect(repo.get<string>('logLevel')).toBe('info')
    expect(repo.get<boolean>('customFlag')).toBe(true)
    expect(repo.get<unknown>('customObject')).toEqual({ nested: [1, 'a', null], ok: true })
  })

  it('set aynı anahtarı günceller (upsert)', () => {
    repo.set('theme', 'dark')
    repo.set('theme', 'light')

    expect(repo.get('theme')).toBe('light')
    expect(repo.getAll()).toEqual({ theme: 'light' })
  })

  it('delete anahtarı siler, olmayan anahtar için hata vermez', () => {
    repo.set('theme', 'dark')
    repo.set('logLevel', 'warn')

    repo.delete('theme')
    expect(repo.get('theme')).toBeUndefined()
    expect(repo.getAll()).toEqual({ logLevel: 'warn' })

    expect(() => repo.delete('olmayan-anahtar')).not.toThrow()
  })

  it('getAll tüm ayarları çözümlenmiş olarak döndürür', () => {
    repo.set('theme', 'dark')
    repo.set('trashRetentionDays', 7)
    repo.set('logLevel', 'debug')

    expect(repo.getAll()).toEqual({
      theme: 'dark',
      trashRetentionDays: 7,
      logLevel: 'debug'
    })
  })

  it('bozuk JSON içeren kayıt için get undefined, getAll kaydı atlar', () => {
    handle.db
      .insert(settingsTable)
      .values({ key: 'bozuk', value: '{gecersiz-json', updatedAt: Date.now() })
      .run()
    repo.set('theme', 'dark')

    expect(repo.get('bozuk')).toBeUndefined()
    expect(repo.getAll()).toEqual({ theme: 'dark' })
  })
})

describe('settings Zod şeması', () => {
  it('geçerli ayar anahtarlarını kabul eder', () => {
    expect(settingKeySchema.safeParse('theme').success).toBe(true)
    expect(settingKeySchema.safeParse('trashRetentionDays').success).toBe(true)
    expect(settingKeySchema.safeParse('logLevel').success).toBe(true)
    expect(settingKeySchema.safeParse('bilinmeyen').success).toBe(false)
    expect(settingKeySchema.safeParse(42).success).toBe(false)
  })

  it('geçerli değerleri kabul eder', () => {
    expect(settingValueSchemas.theme.safeParse('dark').success).toBe(true)
    expect(settingValueSchemas.theme.safeParse('light').success).toBe(true)
    expect(settingValueSchemas.trashRetentionDays.safeParse(30).success).toBe(true)
    expect(settingValueSchemas.logLevel.safeParse('error').success).toBe(true)
    expect(settingValueSchemas.logLevel.safeParse('debug').success).toBe(true)

    const parsed = settingsSchema.safeParse({
      theme: 'dark',
      trashRetentionDays: 30,
      logLevel: 'info'
    })
    expect(parsed.success).toBe(true)
  })

  it('language anahtarı geçerlidir; varsayılanı tr, settingsSchema eksikse tr koyar', () => {
    expect(settingKeySchema.safeParse('language').success).toBe(true)

    const single = settingValueSchemas.language.safeParse(undefined)
    expect(single.success).toBe(true)
    if (single.success) expect(single.data).toBe('tr')

    const parsed = settingsSchema.safeParse({
      theme: 'dark',
      trashRetentionDays: 30,
      logLevel: 'info'
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) expect(parsed.data.language).toBe('tr')
  })

  it('language için tr ve en kabul edilir', () => {
    const tr = settingValueSchemas.language.safeParse('tr')
    const en = settingValueSchemas.language.safeParse('en')
    expect(tr.success).toBe(true)
    expect(en.success).toBe(true)
    if (tr.success) expect(tr.data).toBe('tr')
    if (en.success) expect(en.data).toBe('en')
  })

  it('geçersiz language değerlerini reddeder', () => {
    expect(settingValueSchemas.language.safeParse('de').success).toBe(false)
    expect(settingValueSchemas.language.safeParse('EN').success).toBe(false)
    expect(settingValueSchemas.language.safeParse('tr-TR').success).toBe(false)
    expect(settingValueSchemas.language.safeParse(1033).success).toBe(false)
    expect(settingValueSchemas.language.safeParse(null).success).toBe(false)

    const parsed = settingsSchema.safeParse({
      theme: 'dark',
      language: 'fr',
      trashRetentionDays: 30,
      logLevel: 'info'
    })
    expect(parsed.success).toBe(false)
  })

  it('geçersiz değerleri reddeder', () => {
    expect(settingValueSchemas.theme.safeParse('mor').success).toBe(false)
    expect(settingValueSchemas.trashRetentionDays.safeParse(0).success).toBe(false)
    expect(settingValueSchemas.trashRetentionDays.safeParse(366).success).toBe(false)
    expect(settingValueSchemas.trashRetentionDays.safeParse(1.5).success).toBe(false)
    expect(settingValueSchemas.trashRetentionDays.safeParse('30').success).toBe(false)
    expect(settingValueSchemas.logLevel.safeParse('verbose').success).toBe(false)

    const parsed = settingsSchema.safeParse({
      theme: 'mor',
      trashRetentionDays: 30,
      logLevel: 'info'
    })
    expect(parsed.success).toBe(false)
  })
})
