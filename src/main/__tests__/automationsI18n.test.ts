import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { dictionaries, type I18nKey } from '../../shared/i18n'

const RENDERER_DIR = join(__dirname, '../../renderer/src')
const AUTOMATIONS_DIR = join(RENDERER_DIR, 'features/automations')
const SHARED_SOURCES = [
  join(__dirname, '../../shared/automationTemplates.ts'),
  join(__dirname, '../../shared/automationStepDefaults.ts')
]
const PLACEHOLDER_PATTERN = /\$\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g
const TURKISH_CHARS = /[çğıöşüÇĞİÖŞÜ]/
const NAMESPACES = ['automations.', 'templates.'] as const

function featureSources(dir: string): Array<{ file: string; content: string }> {
  return readdirSync(dir)
    .filter((name) => /\.(ts|tsx)$/.test(name))
    .map((file) => ({ file, content: readFileSync(join(dir, file), 'utf8') }))
}

/** Otomasyon modülü + şablon/adım varsayılanı anahtarlarını taşıyan paylaşılan dosyalar. */
function allNamespaceSources(): Array<{ file: string; content: string }> {
  return [
    ...featureSources(AUTOMATIONS_DIR),
    ...SHARED_SOURCES.map((path) => ({
      file: path.slice(join(__dirname, '../..').length + 1),
      content: readFileSync(path, 'utf8')
    }))
  ]
}

function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]).sort()
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

describe('automations.* ve templates.* i18n anahtarları', () => {
  const sources = allNamespaceSources()

  it('modüldeki referanslar tr ve en sözlüklerinde tanımlıdır', () => {
    const referenced = new Set<string>()
    const problems: string[] = []

    for (const { file, content } of sources) {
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
          !key.startsWith('automations.') &&
          !key.startsWith('templates.') &&
          !key.startsWith('common.')
        ) {
          problems.push(`${file}: ${key} (automations./templates./common. değil)`)
        }
      }
    }

    expect(referenced.size).toBeGreaterThanOrEqual(180)
    expect(problems).toEqual([])
  })

  it('sözlükteki tüm automations.* ve templates.* anahtarları modülde kullanılır', () => {
    const used = new Set<string>()
    for (const { content } of sources) {
      for (const match of content.matchAll(/'((?:automations|templates)\.[A-Za-z0-9_.-]+)'/g)) {
        used.add(match[1])
      }
    }
    const unused = (Object.keys(dictionaries.tr) as I18nKey[]).filter(
      (key) => (key.startsWith('automations.') || key.startsWith('templates.')) && !used.has(key)
    )

    expect(unused).toEqual([])
  })

  it('iki dillilikte tüm 15 adım türü, 10 operatör ve 7 değişken anahtarı vardır', () => {
    const stepTypes = [
      'scanFolder',
      'moveFile',
      'copyFile',
      'renameFile',
      'createFolder',
      'filterFiles',
      'mergePdf',
      'splitPdf',
      'launchApp',
      'openFolder',
      'openDocument',
      'wait',
      'askUser',
      'notify',
      'report'
    ]
    const ops = [
      'eq',
      'neq',
      'gt',
      'gte',
      'lt',
      'lte',
      'contains',
      'startsWith',
      'endsWith',
      'matches'
    ]
    const vars = ['fileSizeMB', 'fileCount', 'fileName', 'fileExt', 'lastError', 'date', 'runId']
    const keys = [
      ...stepTypes.map((type) => `automations.stepType.${type}`),
      ...ops.map((op) => `automations.condition.op.${op}`),
      ...vars.map((name) => `automations.condition.vars.${name}`)
    ]
    for (const key of keys) {
      expect(dictionaries.tr[key as I18nKey], `tr: ${key}`).toBeTruthy()
      expect(dictionaries.en[key as I18nKey], `en: ${key}`).toBeTruthy()
    }
  })
})

describe('automations.* ve templates.* yer tutucuları', () => {
  it('tr ve en sözlüklerinde aynı ${...} yer tutucularını kullanır', () => {
    const mismatches: string[] = []

    for (const key of Object.keys(dictionaries.tr) as I18nKey[]) {
      if (!key.startsWith('automations.') && !key.startsWith('templates.')) continue
      const tr = dictionaries.tr[key]
      const en = dictionaries.en[key] as string
      if (placeholders(tr).join(',') !== placeholders(en).join(',')) mismatches.push(key)
    }

    expect(mismatches).toEqual([])
  })
})

describe('B3a kapsamındaki otomasyon bileşenlerinde hard-coded Türkçe metin', () => {
  const files = featureSources(AUTOMATIONS_DIR).map(({ file, content }) => ({
    file: `features/automations/${file}`,
    content
  }))

  it('automations/* dosyaları yorum dışında Türkçe karakter içermez', () => {
    const offenders: string[] = []

    for (const { file, content } of files) {
      const lines = stripComments(content).split(/\r?\n/)
      lines.forEach((line, index) => {
        if (TURKISH_CHARS.test(line)) offenders.push(`${file}:${index + 1}: ${line.trim()}`)
      })
    }

    expect(offenders).toEqual([])
    expect(files.length).toBe(9)
  })
})
