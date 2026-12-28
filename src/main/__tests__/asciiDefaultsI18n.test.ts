import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { defaultStep, defaultStepParams } from '../../shared/automationStepDefaults'
import { t as translate } from '../../shared/i18n'
import type { Language } from '../../shared/schemas/settings'

const RENDERER_DIR = join(__dirname, '../../renderer/src')
const TURKISH_CHARS = /[çğıöşüÇĞİÖŞÜ]/

function translator(language: Language) {
  return (key: Parameters<typeof translate>[0]): string => translate(key, undefined, language)
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

describe('ASCII Türkçe varsayılanlar — adım ekleme (defaultStepParams)', () => {
  it('EN: renameFile → file_{n}, mergePdf → ${targetDir}\\merged.pdf, report → ${targetDir}\\report.json', () => {
    const t = translator('en')
    expect(defaultStepParams('renameFile', t)).toEqual({ pattern: 'file_{n}' })
    expect(defaultStepParams('mergePdf', t)).toEqual({
      outputPath: '${targetDir}\\merged.pdf',
      overwrite: false
    })
    expect(defaultStepParams('report', t)).toEqual({
      outputPath: '${targetDir}\\report.json',
      format: 'json',
      includeSteps: true
    })
  })

  it('TR: mevcut Türkçe varsayılanlar korunur (dosya_{n}, birlesik.pdf, rapor.json)', () => {
    const t = translator('tr')
    expect(defaultStepParams('renameFile', t)).toEqual({ pattern: 'dosya_{n}' })
    expect(defaultStepParams('mergePdf', t)).toEqual({
      outputPath: '${targetDir}\\birlesik.pdf',
      overwrite: false
    })
    expect(defaultStepParams('report', t)).toEqual({
      outputPath: '${targetDir}\\rapor.json',
      format: 'json',
      includeSteps: true
    })
  })

  it('EN varsayılanlarında Türkçe karakter ya da dosya adı kalmaz', () => {
    const t = translator('en')
    const types = [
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
    ] as const

    for (const type of types) {
      const step = defaultStep(type, `${type}-1`, t)
      expect(step.type).toBe(type)
      expect(step.id).toBe(`${type}-1`)
      expect(TURKISH_CHARS.test(JSON.stringify(step.params)), type).toBe(false)
    }
  })

  it('askUser / notify EN varsayılanları İngilizce metin kullanır', () => {
    const t = translator('en')
    expect(defaultStepParams('askUser', t)).toEqual({
      title: 'Continue?',
      message: 'Should the operation continue?'
    })
    expect(defaultStepParams('notify', t)).toEqual({
      title: 'Notification',
      message: 'The operation is complete.',
      level: 'info'
    })
  })
})

describe('ASCII Türkçe varsayılanlar — PDF çıktı adları (pdf.defaults.*)', () => {
  it('EN: part, output.pdf, document.docx, text.txt', () => {
    expect(translate('pdf.defaults.prefix', undefined, 'en')).toBe('part')
    expect(translate('pdf.defaults.pdfFileName', undefined, 'en')).toBe('output.pdf')
    expect(translate('pdf.defaults.docxFileName', undefined, 'en')).toBe('document.docx')
    expect(translate('pdf.defaults.textFileName', undefined, 'en')).toBe('text.txt')
  })

  it('TR: bolum, cikti.pdf, belge.docx, metin.txt', () => {
    expect(translate('pdf.defaults.prefix', undefined, 'tr')).toBe('bolum')
    expect(translate('pdf.defaults.pdfFileName', undefined, 'tr')).toBe('cikti.pdf')
    expect(translate('pdf.defaults.docxFileName', undefined, 'tr')).toBe('belge.docx')
    expect(translate('pdf.defaults.textFileName', undefined, 'tr')).toBe('metin.txt')
  })

  it('EN PDF varsayılanlarında Türkçe karakter yoktur', () => {
    const values = [
      translate('pdf.defaults.prefix', undefined, 'en'),
      translate('pdf.defaults.pdfFileName', undefined, 'en'),
      translate('pdf.defaults.docxFileName', undefined, 'en'),
      translate('pdf.defaults.textFileName', undefined, 'en')
    ]
    expect(values.some((value) => TURKISH_CHARS.test(value))).toBe(false)
  })
})

describe('ASCII Türkçe varsayılanlar — bileşenlerde sabit dosya adı kalmadı', () => {
  const files = [
    {
      file: 'features/automations/AddStepDialog.tsx',
      literal: /'dosya_|birlesik\.pdf|rapor\.json/
    },
    { file: 'features/pdf/PdfPage.tsx', literal: /'bolum'|'cikti\.pdf'|'belge\.docx'|'metin\.txt'/ }
  ]

  it.each(files)('$file içinde sabit ASCII Türkçe varsayılan yoktur', ({ file, literal }) => {
    const source = stripComments(readFileSync(join(RENDERER_DIR, file), 'utf8'))
    expect(source).not.toMatch(literal)
  })
})
