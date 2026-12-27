import { afterEach, describe, expect, it, vi } from 'vitest'
import { dictionaries, t, type I18nKey } from '../../shared/i18n'

describe('shared/i18n sözlükleri ve t() yardımcısı', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('tr ve en sözlükleri birebir aynı anahtar kümesine sahiptir', () => {
    expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries.tr).sort())
  })

  it('t() varsayılan olarak Türkçe, lang=en ile İngilizce döner', () => {
    expect(t('sidebar.dashboard')).toBe('Genel Bakış')
    expect(t('sidebar.dashboard', undefined, 'tr')).toBe('Genel Bakış')
    expect(t('sidebar.dashboard', undefined, 'en')).toBe('Dashboard')
    expect(t('settings.title', undefined, 'en')).toBe('Settings')
    expect(t('settings.title', undefined, 'tr')).toBe('Ayarlar')
  })

  it('${param} yer tutucularını verilen değerlerle değiştirir', () => {
    expect(t('dashboard.stats.runs7.sub', { count: 5 }, 'tr')).toBe('30 günde 5 çalıştırma')
    expect(t('dashboard.stats.runs7.sub', { count: 5 }, 'en')).toBe('5 runs in 30 days')
    expect(
      t('dashboard.topAutomations.rowMeta', { count: 3, date: '27.12.2026 10:00' }, 'en')
    ).toBe('3 runs in the last 30 days · Last: 27.12.2026 10:00')
  })

  it('bilinmeyen anahtar için anahtarın kendisini döner ve konsola uyarı basar', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const result = t('olmayan.anahtar' as I18nKey)

    expect(result).toBe('olmayan.anahtar')
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('en sözlüğünde eksik anahtar varsa tr değerine düşer ve konsola uyarı basar', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const dict = dictionaries.en as Partial<Record<I18nKey, string>>
    const original = dict['sidebar.dashboard']
    delete dict['sidebar.dashboard']

    try {
      expect(t('sidebar.dashboard', undefined, 'en')).toBe('Genel Bakış')
      expect(warn).toHaveBeenCalledTimes(1)
    } finally {
      dict['sidebar.dashboard'] = original
    }
  })
})
