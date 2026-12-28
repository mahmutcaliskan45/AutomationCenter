import { describe, expect, it } from 'vitest'
import {
  AUTOMATION_TEMPLATES,
  fromTemplate,
  templateParamKeys
} from '../../shared/automationTemplates'
import { dictionaries, type I18nKey } from '../../shared/i18n'
import type { AutomationDefinition } from '../../shared/schemas/automation'

const TURKISH_CHARS = /[çğıöşüÇĞİÖŞÜ]/

function stepParams(definition: AutomationDefinition, stepId: string): Record<string, unknown> {
  const step = definition.steps.find((item) => item.id === stepId)
  if (!step) throw new Error(`Adım bulunamadı: ${stepId}`)
  return step.params as Record<string, unknown>
}

function templateDefinition(key: string): AutomationDefinition {
  const template = AUTOMATION_TEMPLATES.find((item) => item.key === key)
  if (!template) throw new Error(`Şablon bulunamadı: ${key}`)
  return template.definition
}

describe('fromTemplate — şablon adım param larının dile göre çözümü', () => {
  it("EN: project-ready → notify title 'Project ready', message 'Development environment opened.'", () => {
    const clone = fromTemplate('project-ready', 'new-id-en', 'en')
    const params = stepParams(clone, 'notify-ready')

    expect(params.title).toBe('Project ready')
    expect(params.message).toBe('Development environment opened.')
    expect(TURKISH_CHARS.test(JSON.stringify(clone))).toBe(false)
    expect(clone.id).toBe('new-id-en')
  })

  it('TR: project-ready → notify title "Proje hazır", message "Geliştirme ortamı açıldı."', () => {
    const clone = fromTemplate('project-ready', 'new-id-tr', 'tr')
    const params = stepParams(clone, 'notify-ready')

    expect(params.title).toBe('Proje hazır')
    expect(params.message).toBe('Geliştirme ortamı açıldı.')
  })

  it('dil verilmezse TR varsayılanları kullanılır', () => {
    const clone = fromTemplate('project-ready', 'new-id-default')
    expect(stepParams(clone, 'notify-ready').title).toBe('Proje hazır')
  })

  it('EN: merge-pdfs dosya adları merged.pdf / report.json olur', () => {
    const clone = fromTemplate('merge-pdfs', 'id', 'en')
    expect(stepParams(clone, 'merge-pdfs').outputPath).toBe('${targetDir}\\merged.pdf')
    expect(stepParams(clone, 'write-report').outputPath).toBe('${targetDir}\\report.json')
    expect(TURKISH_CHARS.test(JSON.stringify(clone))).toBe(false)
  })

  it('TR: merge-pdfs dosya adları şablon tanımıyla birebir aynı kalır', () => {
    const clone = fromTemplate('merge-pdfs', 'id', 'tr')
    const source = templateDefinition('merge-pdfs')
    expect(stepParams(clone, 'merge-pdfs').outputPath).toBe(
      stepParams(source, 'merge-pdfs').outputPath
    )
    expect(stepParams(clone, 'write-report').outputPath).toBe(
      stepParams(source, 'write-report').outputPath
    )
  })

  it('EN: daily-backup backup-${date} ve report.txt kullanır', () => {
    const clone = fromTemplate('daily-backup', 'id', 'en')
    expect(stepParams(clone, 'copy-backup').targetDir).toBe('${targetDir}\\backup-${date}')
    expect(stepParams(clone, 'write-backup-report').outputPath).toBe(
      '${targetDir}\\backup-${date}\\report.txt'
    )
    expect(TURKISH_CHARS.test(JSON.stringify(clone))).toBe(false)
  })

  it('TR: daily-backup dosya adları şablon tanımıyla birebir aynı kalır', () => {
    const clone = fromTemplate('daily-backup', 'id', 'tr')
    const source = templateDefinition('daily-backup')
    expect(stepParams(clone, 'copy-backup').targetDir).toBe(
      stepParams(source, 'copy-backup').targetDir
    )
    expect(stepParams(clone, 'write-backup-report').outputPath).toBe(
      stepParams(source, 'write-backup-report').outputPath
    )
  })

  it('kaynak şablon tanımı ve diğer adımlar değişmez; kimlik yeni verilir', () => {
    const before = JSON.stringify(templateDefinition('project-ready'))
    const clone = fromTemplate('project-ready', 'fresh-id', 'en')

    expect(JSON.stringify(templateDefinition('project-ready'))).toBe(before)
    expect(clone).not.toBe(templateDefinition('project-ready'))
    expect(clone.steps).not.toBe(templateDefinition('project-ready').steps)
    expect(clone.steps[0].params).toEqual(templateDefinition('project-ready').steps[0].params)
    expect(stepParams(clone, 'notify-ready').level).toBe('info')
  })

  it('tüm şablonlarda EN kopyada Türkçe karakter kalmaz (downloads-organize dahil)', () => {
    const offenders = AUTOMATION_TEMPLATES.filter((template) =>
      TURKISH_CHARS.test(JSON.stringify(fromTemplate(template.key, 'id', 'en').steps))
    ).map((template) => template.key)

    expect(offenders).toEqual([])
  })

  it('bilinmeyen şablon anahtarı hata fırlatır', () => {
    expect(() => fromTemplate('olmayan-sablon', 'id', 'en')).toThrow(/olmayan-sablon/)
  })
})

describe('templateParamKeys — anahtar haritası tutarlılığı', () => {
  it('her param anahtarı gerçek bir adım/alanı işaret eder ve TR değeri şablonla aynıdır', () => {
    const problems: string[] = []

    for (const template of AUTOMATION_TEMPLATES) {
      const mapping = templateParamKeys(template.key)
      if (!mapping) continue
      for (const [stepId, fields] of Object.entries(mapping)) {
        const step = template.definition.steps.find((item) => item.id === stepId)
        if (!step) {
          problems.push(`${template.key}: adım yok (${stepId})`)
          continue
        }
        const params = step.params as Record<string, unknown>
        for (const [field, key] of Object.entries(fields)) {
          if (!(field in params)) problems.push(`${template.key}:${stepId}: alan yok (${field})`)
          if (!(key in dictionaries.tr)) problems.push(`${template.key}: tr anahtarı yok (${key})`)
          if (!(key in dictionaries.en)) problems.push(`${template.key}: en anahtarı yok (${key})`)
          if (dictionaries.tr[key as I18nKey] !== params[field]) {
            problems.push(`${template.key}:${stepId}.${field}: tr değeri şablonla farklı`)
          }
          if (!(dictionaries.en[key as I18nKey] ?? '').trim()) {
            problems.push(`${template.key}:${stepId}.${field}: en değeri boş`)
          }
        }
      }
    }

    expect(problems).toEqual([])
  })

  it('param anahtarları templates.<id>.steps.<stepId>.params.<field> biçimindedir', () => {
    const camel = (key: string): string =>
      key.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())

    for (const template of AUTOMATION_TEMPLATES) {
      const mapping = templateParamKeys(template.key)
      if (!mapping) continue
      for (const [stepId, fields] of Object.entries(mapping)) {
        for (const [field, key] of Object.entries(fields)) {
          expect(key).toBe(`templates.${camel(template.key)}.steps.${stepId}.params.${field}`)
        }
      }
    }
  })
})
