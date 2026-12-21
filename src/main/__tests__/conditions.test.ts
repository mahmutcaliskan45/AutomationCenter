import { describe, expect, it } from 'vitest'
import {
  automationStepSchema,
  type Condition,
  type ConditionContext
} from '../../shared/schemas/automation'
import { evaluateCondition } from '../services/automation/conditions'

const context: ConditionContext = {
  vars: { count: '12', label: 'Quarterly Report', active: 'true' },
  state: {
    files: [
      {
        path: 'C:/docs/a.pdf',
        name: 'a.pdf',
        ext: 'pdf',
        size: 1024,
        modifiedAt: 100,
        isDirectory: false
      },
      {
        path: 'C:/docs/b.txt',
        name: 'b.txt',
        ext: 'txt',
        size: 2048,
        modifiedAt: 200,
        isDirectory: false
      }
    ]
  },
  currentFile: { fileName: 'a.pdf', fileExt: 'pdf', filePath: 'C:/docs/a.pdf', fileSizeMB: 1 },
  runId: 'run-test'
}
const condition = (value: unknown): Condition => value as Condition

const operations: Array<[string, Condition, boolean]> = [
  ['eq', condition({ op: 'eq', left: 3, right: 3 }), true],
  ['neq', condition({ op: 'neq', left: 3, right: 4 }), true],
  ['gt', condition({ op: 'gt', left: 4, right: 3 }), true],
  ['gte', condition({ op: 'gte', left: 3, right: 3 }), true],
  ['lt', condition({ op: 'lt', left: 2, right: 3 }), true],
  ['lte', condition({ op: 'lte', left: 3, right: 3 }), true],
  ['contains', condition({ op: 'contains', left: 'Quarterly Report', right: 'report' }), true],
  [
    'startsWith',
    condition({ op: 'startsWith', left: 'Quarterly Report', right: 'quarterly' }),
    true
  ],
  ['endsWith', condition({ op: 'endsWith', left: 'Quarterly Report', right: 'REPORT' }), true],
  [
    'matches',
    condition({ op: 'matches', left: 'quarterly-report.pdf', right: '^quarterly.*\\.pdf$' }),
    true
  ]
]

describe('automation condition evaluator', () => {
  it.each(operations)('evaluates %s', (_name, input, expected) => {
    expect(evaluateCondition(input, context).result).toBe(expected)
  })

  it('evaluates AND, OR, NOT and nested conditions', () => {
    expect(
      evaluateCondition(
        condition({
          and: [
            { op: 'gte', left: { var: 'count' }, right: 12 },
            {
              or: [
                { op: 'eq', left: { var: 'fileCount' }, right: 2 },
                { op: 'eq', left: 1, right: 0 }
              ]
            },
            { not: { op: 'eq', left: { var: 'fileExt' }, right: 'txt' } }
          ]
        }),
        context
      ).result
    ).toBe(true)
    expect(
      evaluateCondition(
        condition({
          or: [
            { op: 'eq', left: 1, right: 2 },
            { op: 'eq', left: 2, right: 2 }
          ]
        }),
        context
      ).result
    ).toBe(true)
    expect(
      evaluateCondition(condition({ not: { op: 'eq', left: 1, right: 2 } }), context).result
    ).toBe(true)
  })

  it('resolves run variables and built-in file/run state', () => {
    expect(
      evaluateCondition(condition({ op: 'eq', left: { var: 'count' }, right: 12 }), context).result
    ).toBe(true)
    expect(
      evaluateCondition(condition({ op: 'eq', left: { var: 'fileCount' }, right: '2' }), context)
        .result
    ).toBe(true)
    expect(
      evaluateCondition(condition({ op: 'eq', left: { var: 'fileName' }, right: 'a.pdf' }), context)
        .result
    ).toBe(true)
    expect(
      evaluateCondition(condition({ op: 'eq', left: { var: 'fileSizeMB' }, right: 1 }), context)
        .result
    ).toBe(true)
    expect(
      evaluateCondition(condition({ op: 'eq', left: { var: 'runId' }, right: 'run-test' }), context)
        .result
    ).toBe(true)
    expect(
      evaluateCondition(
        condition({ op: 'eq', left: { var: 'date' }, right: 'not-a-date' }),
        context
      ).result
    ).toBe(false)
  })

  it('coerces numeric strings for numeric comparisons and falls back to lexical strings', () => {
    expect(evaluateCondition(condition({ op: 'gt', left: '10', right: '2' }), context).result).toBe(
      true
    )
    expect(
      evaluateCondition(condition({ op: 'lt', left: 'apple', right: 'banana' }), context).result
    ).toBe(true)
    expect(
      evaluateCondition(condition({ op: 'eq', left: { var: 'active' }, right: 'true' }), context)
        .result
    ).toBe(true)
  })

  it('fails explicitly for unknown variables, missing operands and invalid regex', () => {
    expect(() =>
      evaluateCondition(condition({ op: 'eq', left: { var: 'missing' }, right: 'x' }), context)
    ).toThrow('bilinmeyen değişken')
    expect(() => evaluateCondition(condition({ op: 'eq', left: 1 }), context)).toThrow(
      'right değeri gerekli'
    )
    expect(() =>
      evaluateCondition(condition({ op: 'matches', left: 'file', right: '[' }), context)
    ).toThrow('Geçersiz koşul regex')
  })

  it('rejects regex structures likely to cause catastrophic backtracking and long patterns', () => {
    expect(() =>
      evaluateCondition(condition({ op: 'matches', left: 'aaaa', right: '(a+)+' }), context)
    ).toThrow('güvenli olmayan')
    expect(() =>
      evaluateCondition(condition({ op: 'matches', left: 'aaaa', right: 'a*a*a*b' }), context)
    ).toThrow('birden fazla tekrar işleci')
    expect(() =>
      evaluateCondition(condition({ op: 'matches', left: 'a', right: 'a'.repeat(257) }), context)
    ).toThrow('256 karakterden uzun')
  })

  it('rejects excessively deep condition trees during Zod validation', () => {
    let nested: unknown = { op: 'eq', left: 1, right: 1 }
    for (let index = 0; index < 40; index += 1) nested = { not: nested }
    expect(
      automationStepSchema.safeParse({
        id: 'deep',
        type: 'wait',
        condition: nested,
        params: { milliseconds: 0 }
      }).success
    ).toBe(false)
  })

  it('returns false with a reason when a valid condition does not match', () => {
    expect(evaluateCondition(condition({ op: 'eq', left: 1, right: 2 }), context)).toMatchObject({
      result: false,
      reason: expect.any(String)
    })
  })
})
