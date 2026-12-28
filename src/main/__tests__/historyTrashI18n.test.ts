import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { dictionaries, type I18nKey } from '../../shared/i18n'

const RENDERER_DIR = join(__dirname, '../../renderer/src')
const HISTORY_PAGE = join(RENDERER_DIR, 'features/history/HistoryPage.tsx')
const PLACEHOLDER_PAGE = join(RENDERER_DIR, 'components/PlaceholderPage.tsx')
const SCOPE_FILES = [
  { file: 'features/history/HistoryPage.tsx', path: HISTORY_PAGE },
  { file: 'components/PlaceholderPage.tsx', path: PLACEHOLDER_PAGE }
] as const
const PLACEHOLDER_PATTERN = /\$\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g
const TURKISH_CHARS = /[çğıöşüÇĞİÖŞÜ]/
const NAMESPACES = ['history.', 'trash.'] as const

function sources(): Array<{ file: string; content: string }> {
  return SCOPE_FILES.map(({ file, path }) => ({ file, content: readFileSync(path, 'utf8') }))
}

function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]).sort()
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

describe('history.*, trash.* ve common.placeholder.* i18n anahtarları', () => {
  const files = sources()

  it('tr ve en sözlükleri birebir aynı anahtar kümesine sahiptir', () => {
    expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries.tr).sort())
  })

  it('sayfalardaki history.* ve trash.* referansları tr ve en sözlüklerinde tanımlıdır', () => {
    const referenced = new Set<string>()
    const problems: string[] = []

    for (const { file, content } of files) {
      for (const namespace of NAMESPACES) {
        for (const match of content.matchAll(
          new RegExp(`'(${namespace.replace('.', '\\.')}[A-Za-z0-9_.-]+)'`, 'g')
        )) {
          const key = match[1]
          referenced.add(key)
          if (!(key in dictionaries.tr)) problems.push(`${file}: ${key} (tr)`)
          if (!(key in dictionaries.en)) problems.push(`${file}: ${key} (en)`)
        }
      }
      for (const match of content.matchAll(/\bt\(\s*'([^']+)'/g)) {
        const key = match[1]
        if (
          !key.startsWith('history.') &&
          !key.startsWith('trash.') &&
          !key.startsWith('common.')
        ) {
          problems.push(`${file}: ${key} (history./trash./common. değil)`)
        }
      }
    }

    expect(referenced.size).toBeGreaterThanOrEqual(100)
    expect(problems).toEqual([])
  })

  it('sözlükteki tüm history.* ve trash.* anahtarları HistoryPage tarafından kullanılır', () => {
    const historyContent = readFileSync(HISTORY_PAGE, 'utf8')
    const used = new Set<string>()
    for (const match of historyContent.matchAll(/'((?:history|trash)\.[A-Za-z0-9_.-]+)'/g)) {
      used.add(match[1])
    }
    const unused = (Object.keys(dictionaries.tr) as I18nKey[]).filter(
      (key) => (key.startsWith('history.') || key.startsWith('trash.')) && !used.has(key)
    )

    expect(unused).toEqual([])
  })

  it('common.placeholder.* anahtarları tanımlıdır ve PlaceholderPage tarafından kullanılır', () => {
    const content = readFileSync(PLACEHOLDER_PAGE, 'utf8')
    const used = new Set<string>()
    for (const match of content.matchAll(/'(common\.placeholder\.[A-Za-z0-9_.-]+)'/g)) {
      used.add(match[1])
    }
    const placeholderKeys = (Object.keys(dictionaries.tr) as I18nKey[]).filter((key) =>
      key.startsWith('common.placeholder.')
    )

    expect(placeholderKeys.length).toBeGreaterThanOrEqual(3)
    for (const key of placeholderKeys) {
      expect(dictionaries.en[key], `en: ${key}`).toBeTruthy()
      expect(used.has(key), `kullanılmayan: ${key}`).toBe(true)
    }
  })

  it('templates.* anahtarları iki dilde de tanımlıdır', () => {
    const templateKeys = (Object.keys(dictionaries.tr) as I18nKey[]).filter((key) =>
      key.startsWith('templates.')
    )

    expect(templateKeys.length).toBeGreaterThanOrEqual(11)
    for (const key of templateKeys) {
      expect(dictionaries.en[key], `en: ${key}`).toBeTruthy()
    }
  })

  it('tr metinleri eski arayüzle birebir aynıdır', () => {
    expect(dictionaries.tr['history.title']).toBe('İşlem Geçmişi')
    expect(dictionaries.tr['history.tabs.runs']).toBe('Çalıştırmalar')
    expect(dictionaries.tr['history.tabs.operations']).toBe('Operasyonlar')
    expect(dictionaries.tr['history.tabs.trash']).toBe('Çöp Kutusu')
    expect(dictionaries.tr['history.run.rerun']).toBe('Yeniden Çalıştır')
    expect(dictionaries.tr['history.ops.undo']).toBe('Geri Al')
    expect(dictionaries.tr['history.ops.undoAll']).toBe('Tümünü Geri Al')
    expect(dictionaries.tr['trash.purge.action']).toBe('Kalıcı Sil')
    expect(dictionaries.tr['trash.expired.action']).toBe('Süresi Dolanları Şimdi Temizle')
    expect(dictionaries.tr['trash.confirm.purgeTitle']).toBe('Kalıcı silme onayı')
    expect(dictionaries.tr['trash.confirm.purgeDescription']).toBe(
      'Seçilen ${count} öğe kalıcı olarak silinecek. Bu işlem geri alınamaz.'
    )
    expect(dictionaries.tr['common.placeholder.notReady']).toBe('Bu modül henüz hazır değil')
  })
})

describe('history.*, trash.*, templates.* ve common.placeholder.* yer tutucuları', () => {
  const namespaces = ['history.', 'trash.', 'templates.', 'common.placeholder.']

  it('tr ve en sözlüklerinde aynı ${...} yer tutucularını kullanır', () => {
    const mismatches: string[] = []

    for (const key of Object.keys(dictionaries.tr) as I18nKey[]) {
      if (!namespaces.some((prefix) => key.startsWith(prefix))) continue
      const tr = dictionaries.tr[key]
      const en = dictionaries.en[key] as string
      if (placeholders(tr).join(',') !== placeholders(en).join(',')) mismatches.push(key)
    }

    expect(mismatches).toEqual([])
  })
})

describe('B3b kapsamındaki geçmiş/çöp/placeholder bileşenlerinde hard-coded Türkçe metin', () => {
  const files = sources()

  it('HistoryPage ve PlaceholderPage yorum dışında Türkçe karakter içermez', () => {
    const offenders: string[] = []

    for (const { file, content } of files) {
      const lines = stripComments(content).split(/\r?\n/)
      lines.forEach((line, index) => {
        if (TURKISH_CHARS.test(line)) offenders.push(`${file}:${index + 1}: ${line.trim()}`)
      })
    }

    expect(offenders).toEqual([])
    expect(files.length).toBe(2)
  })

  it('EN sözlüğünde history/trash metinlerinde Türkçe karakter yoktur', () => {
    const offenders = (Object.keys(dictionaries.en) as I18nKey[]).filter(
      (key) =>
        (key.startsWith('history.') ||
          key.startsWith('trash.') ||
          key.startsWith('common.placeholder.')) &&
        TURKISH_CHARS.test(dictionaries.en[key])
    )

    expect(offenders).toEqual([])
  })
})
