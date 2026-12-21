import { describe, expect, it } from 'vitest'
import type { FileEntry } from '../../shared/schemas/fileOperations'
import { createRunVariables, interpolate, variablesForFile } from '../services/automation/variables'

const sampleFile: FileEntry = {
  path: 'C:\\work\\report.final.PDF',
  name: 'report.final.PDF',
  ext: 'pdf',
  size: 2 * 1024 * 1024,
  modifiedAt: 1,
  isDirectory: false
}

describe('automation variables', () => {
  it('bilinmeyen değişkeni korur ve uyarı ekler', () => {
    const warnings: string[] = []
    expect(interpolate('x-${unknown}', {}, warnings)).toBe('x-${unknown}')
    expect(warnings).toEqual(['Bilinmeyen değişken: unknown'])
  })

  it('tireli ve iç içe değişkenleri çözer', () => {
    const warnings: string[] = []
    expect(
      interpolate(
        '${folder-name}/${file.name}',
        { 'folder-name': '${base}/docs', base: 'C:/data', 'file.name': 'a.txt' },
        warnings
      )
    ).toBe('C:/data/docs/a.txt')
    expect(warnings).toEqual([])
  })

  it('tarih, saat ve runId built-in değişkenlerini üretir; kullanıcı override eder', () => {
    const values = createRunVariables(
      'run-1',
      { date: 'manual-date', sourceDir: 'C:/custom' },
      new Date('2026-03-04T05:06:07.000Z')
    )
    expect(values).toMatchObject({ date: 'manual-date', sourceDir: 'C:/custom', runId: 'run-1' })
    expect(values.time).toMatch(/^\d{2}-\d{2}-\d{2}$/)
  })

  it('dosya bağlamı için name, extension, path ve boyutu yeniden çözer', () => {
    const vars = variablesForFile(createRunVariables('r'), sampleFile)
    expect(interpolate('${fileName}.${fileExt}:${filePath}:${fileSizeMB}', vars)).toBe(
      'report.final.pdf:C:\\work\\report.final.PDF:2.00'
    )
  })

  it.each([
    ['archive.tar.gz', 'archive.tar', 'gz'],
    ['UPPER.PDF', 'UPPER', 'pdf'],
    ['no-extension', 'no-extension', ''],
    ['multi.part.name.docx', 'multi.part.name', 'docx']
  ])('dosya alanlarını doğru ayırır: %s', (name, expectedStem, expectedExt) => {
    const file = { ...sampleFile, name, ext: expectedExt, path: `C:\\\\work\\\\${name}` }
    expect(variablesForFile(createRunVariables('r'), file)).toMatchObject({
      fileName: expectedStem,
      fileExt: expectedExt
    })
  })

  it('klasör bağlamında noktalı klasör adını uzantı saymaz', () => {
    const folder: FileEntry = {
      path: 'C:\\work\\release.v2',
      name: 'release.v2',
      ext: '',
      size: 0,
      modifiedAt: 1,
      isDirectory: true
    }
    expect(variablesForFile(createRunVariables('r'), folder)).toMatchObject({
      fileName: 'release.v2',
      fileExt: ''
    })
  })

  it('döngüsel değişkeni sonsuz çözümlemeden korur', () => {
    const warnings: string[] = []
    expect(interpolate('${a}', { a: '${b}', b: '${a}' }, warnings)).toBe('${a}')
    expect(warnings).toContain('Döngüsel değişken başvurusu: a')
  })
})
