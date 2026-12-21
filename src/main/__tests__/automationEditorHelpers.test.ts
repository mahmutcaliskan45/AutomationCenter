import { describe, expect, it } from 'vitest'
import type { AutomationStep, Condition } from '../../shared/schemas/automation'
import {
  STEP_TYPES,
  STEP_META,
  summarizeFilter
} from '../../renderer/src/features/automations/stepMeta'
import {
  builderToCondition,
  conditionToBuilder,
  isSafeRegexRight,
  validateCondition,
  type ConditionBuilderModel
} from '../../renderer/src/features/automations/conditionModel'

const steps: AutomationStep[] = [
  { id: 'scan', type: 'scanFolder', params: { dir: 'C:/work', recursive: true } },
  { id: 'move', type: 'moveFile', params: { targetDir: 'C:/target', overwrite: 'rename' } },
  { id: 'copy', type: 'copyFile', params: { targetDir: 'C:/target', overwrite: 'skip' } },
  { id: 'rename', type: 'renameFile', params: { pattern: 'dosya_{n}' } },
  { id: 'folder', type: 'createFolder', params: { path: 'C:/target/yeni' } },
  { id: 'filter', type: 'filterFiles', params: { filter: { extensions: ['pdf'] } } },
  { id: 'merge', type: 'mergePdf', params: { outputPath: 'C:/target/a.pdf' } },
  { id: 'split', type: 'splitPdf', params: { mode: 'everyPage', outputDir: 'C:/target' } },
  { id: 'launch', type: 'launchApp', params: { name: 'code', args: ['C:/work'] } },
  { id: 'open-folder', type: 'openFolder', params: { path: 'C:/work' } },
  { id: 'open-doc', type: 'openDocument', params: { path: 'C:/work/a.pdf' } },
  { id: 'wait', type: 'wait', params: { milliseconds: 5000 } },
  { id: 'ask', type: 'askUser', params: { title: 'Devam?', message: 'İşleme devam edilsin mi?' } },
  { id: 'notify', type: 'notify', params: { title: 'Bitti', message: 'Tamamlandı' } },
  { id: 'report', type: 'report', params: { outputPath: 'C:/target/report.json', format: 'json' } }
]

describe('automation editor helpers', () => {
  it('15 adım türü meta ve özet sağlar', () => {
    expect(STEP_TYPES).toHaveLength(15)
    for (const step of steps) {
      expect(STEP_META[step.type].summary(step).length).toBeGreaterThan(0)
    }
  })

  it('dosya filtresi özeti uzantı ve boyut bilgisini üretir', () => {
    expect(
      summarizeFilter({ extensions: ['pdf', 'docx'], minSizeMB: 1, maxSizeMB: 100 })
    ).toContain('.pdf')
    expect(summarizeFilter({})).toBe('Tüm dosyalar')
  })

  it('basit koşul AST → görsel model → AST round-trip yapar', () => {
    const ast: Condition = { op: 'gt', left: { var: 'fileSizeMB' }, right: 100 }
    const model = conditionToBuilder(ast)
    const roundTrip = builderToCondition(model)
    expect(roundTrip).toEqual(ast)
  })

  it('and/or/not gruplaı ile iç içe AST round-trip yapar', () => {
    const ast: Condition = {
      not: {
        and: [
          { op: 'eq', left: { var: 'fileExt' }, right: '.pdf' },
          {
            or: [
              { op: 'gt', left: { var: 'fileCount' }, right: 0 },
              { op: 'contains', left: { var: 'fileName' }, right: 'rapor' }
            ]
          }
        ]
      }
    }
    const model = conditionToBuilder(ast)
    expect(builderToCondition(model)).toEqual(ast)
  })

  it('geçerli koşulu Zod ile doğrular', () => {
    const model: ConditionBuilderModel = {
      kind: 'rule',
      rule: {
        id: 'r1',
        left: { kind: 'var', value: 'fileSizeMB' },
        op: 'gt',
        right: { kind: 'text', value: '100' }
      }
    }
    expect(validateCondition(model).ok).toBe(true)
  })

  it('boş değişken ve güvenli regex sınırını reddeder/uyarır', () => {
    const model: ConditionBuilderModel = {
      kind: 'rule',
      rule: {
        id: 'r2',
        left: { kind: 'var', value: '' },
        op: 'eq',
        right: { kind: 'text', value: 'x' }
      }
    }
    expect(validateCondition(model).ok).toBe(false)
    expect(
      isSafeRegexRight({
        id: 'r3',
        left: { kind: 'var', value: 'fileName' },
        op: 'matches',
        right: { kind: 'text', value: '(a+)+$' }
      })
    ).toBe(false)
  })
})
