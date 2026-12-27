import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { dictionaries, type I18nKey } from '../../shared/i18n'

const RENDERER_DIR = join(__dirname, '../../renderer/src')
const FEATURE_DIRS: Record<'pdf' | 'profiles', string> = {
  pdf: join(RENDERER_DIR, 'features/pdf'),
  profiles: join(RENDERER_DIR, 'features/profiles')
}
const SHARED_FILES = [
  join(RENDERER_DIR, 'components/layout/VersionBadge.tsx'),
  join(RENDERER_DIR, 'components/ui/dialog.tsx')
]
const PLACEHOLDER_PATTERN = /\$\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g
const TURKISH_CHARS = /[çğıöşüÇĞİÖŞÜ]/

function featureSources(dir: string): Array<{ file: string; content: string }> {
  return readdirSync(dir)
    .filter((name) => /\.(ts|tsx)$/.test(name))
    .map((file) => ({ file, content: readFileSync(join(dir, file), 'utf8') }))
}

function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]).sort()
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

describe.each([
  ['pdf', 70],
  ['profiles', 85]
] as const)('%s.* i18n anahtarları', (namespace, minimum) => {
  const sources = featureSources(FEATURE_DIRS[namespace])
  const referenced = new Set<string>()
  const problems: string[] = []

  for (const { file, content } of sources) {
    for (const match of content.matchAll(new RegExp(`'(${namespace}\\.[A-Za-z0-9_.]+)'`, 'g'))) {
      const key = match[1]
      referenced.add(key)
      if (!(key in dictionaries.tr)) problems.push(`${file}: ${key} (tr)`)
      if (!(key in dictionaries.en)) problems.push(`${file}: ${key} (en)`)
    }
    for (const match of content.matchAll(/\bt\(\s*'([^']+)'/g)) {
      if (!match[1].startsWith(`${namespace}.`) && !match[1].startsWith('common.')) {
        problems.push(`${file}: ${match[1]} (${namespace}. ya da common. değil)`)
      }
    }
  }

  it('modüldeki referanslar tr ve en sözlüklerinde tanımlıdır', () => {
    expect(referenced.size).toBeGreaterThanOrEqual(minimum)
    expect(problems).toEqual([])
  })

  it('sözlükteki tüm anahtarlar modülde kullanılır', () => {
    const unused = (Object.keys(dictionaries.tr) as I18nKey[]).filter(
      (key) => key.startsWith(`${namespace}.`) && !referenced.has(key)
    )

    expect(unused).toEqual([])
  })
})

describe('pdf.* ve profiles.* yer tutucuları', () => {
  it('tr ve en sözlüklerinde aynı ${...} yer tutucularını kullanır', () => {
    const mismatches: string[] = []

    for (const key of Object.keys(dictionaries.tr) as I18nKey[]) {
      if (!key.startsWith('pdf.') && !key.startsWith('profiles.')) continue
      const tr = dictionaries.tr[key]
      const en = dictionaries.en[key] as string
      if (placeholders(tr).join(',') !== placeholders(en).join(',')) mismatches.push(key)
    }

    expect(mismatches).toEqual([])
  })
})

describe('B2 kapsamındaki bileşenlerde hard-coded Türkçe metin', () => {
  const files = [
    ...featureSources(FEATURE_DIRS.pdf).map(({ file, content }) => ({
      file: `features/pdf/${file}`,
      content
    })),
    ...featureSources(FEATURE_DIRS.profiles).map(({ file, content }) => ({
      file: `features/profiles/${file}`,
      content
    })),
    ...SHARED_FILES.map((path) => ({
      file: path.slice(RENDERER_DIR.length + 1),
      content: readFileSync(path, 'utf8')
    }))
  ]

  it('PdfPage, PdfToolsPage, ProfilesPage, ProfileEditor, VersionBadge ve Dialog yorum dışında Türkçe karakter içermez', () => {
    const offenders: string[] = []

    for (const { file, content } of files) {
      const lines = stripComments(content).split(/\r?\n/)
      lines.forEach((line, index) => {
        if (TURKISH_CHARS.test(line)) offenders.push(`${file}:${index + 1}: ${line.trim()}`)
      })
    }

    expect(offenders).toEqual([])
    expect(files.length).toBe(6)
  })
})
