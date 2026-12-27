import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { dictionaries, type I18nKey } from '../../shared/i18n'

const FILES_DIR = join(__dirname, '../../renderer/src/features/files')
const PLACEHOLDER_PATTERN = /\$\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g

function featureSources(): Array<{ file: string; content: string }> {
  return readdirSync(FILES_DIR)
    .filter((name) => /\.(ts|tsx)$/.test(name))
    .map((file) => ({ file, content: readFileSync(join(FILES_DIR, file), 'utf8') }))
}

function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]).sort()
}

describe('files.* i18n anahtarları', () => {
  it('Dosyalar modülündeki files.* referansları tr ve en sözlüklerinde tanımlıdır', () => {
    const missing: string[] = []
    const referenced = new Set<string>()

    for (const { file, content } of featureSources()) {
      for (const match of content.matchAll(/'(files\.[A-Za-z0-9_.]+)'/g)) {
        const key = match[1]
        referenced.add(key)
        if (!(key in dictionaries.tr)) missing.push(`${file}: ${key} (tr)`)
        if (!(key in dictionaries.en)) missing.push(`${file}: ${key} (en)`)
      }
      for (const match of content.matchAll(/\bt\(\s*'([^']+)'/g)) {
        if (!match[1].startsWith('files.')) missing.push(`${file}: ${match[1]} (files. değil)`)
      }
    }

    expect(referenced.size).toBeGreaterThan(50)
    expect(missing).toEqual([])
  })

  it('files.* anahtarlarında tr ve en yer tutucuları aynıdır', () => {
    const mismatches: string[] = []

    for (const key of Object.keys(dictionaries.tr) as I18nKey[]) {
      if (!key.startsWith('files.')) continue
      const tr = dictionaries.tr[key]
      const en = dictionaries.en[key] as string
      if (placeholders(tr).join(',') !== placeholders(en).join(',')) mismatches.push(key)
    }

    expect(mismatches).toEqual([])
  })
})
