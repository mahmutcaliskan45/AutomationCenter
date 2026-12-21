import { describe, expect, it } from 'vitest'
import { automationDefinitionSchema, automationStepSchema } from '../../shared/schemas/automation'

const base = { name: 'Test', steps: [{ id: 's1', type: 'scanFolder', params: { dir: 'C:/work' } }] }

describe('automation schemas', () => {
  it('geçerli 5 temel adım türünü kabul eder ve onError varsayılanı stop olur', () => {
    const parsed = automationDefinitionSchema.parse({
      name: 'Core',
      steps: [
        { id: 'a', type: 'scanFolder', params: { dir: 'C:/work' } },
        { id: 'b', type: 'moveFile', params: { targetDir: 'C:/target' } },
        {
          id: 'c',
          type: 'copyFile',
          params: { targetDir: 'C:/target', preserveTimestamps: false }
        },
        { id: 'd', type: 'renameFile', params: { pattern: 'file_{n}' } },
        { id: 'e', type: 'createFolder', params: { path: 'C:/target/new' } }
      ]
    })
    expect(parsed.steps.map((step) => step.type)).toEqual([
      'scanFolder',
      'moveFile',
      'copyFile',
      'renameFile',
      'createFolder'
    ])
    expect(parsed.steps[0].onError).toBe('stop')
  })

  it('geçersiz parametreleri ve bilinmeyen adım türünü reddeder', () => {
    expect(
      automationDefinitionSchema.safeParse({
        ...base,
        steps: [{ id: 'x', type: 'deleteFile', params: {} }]
      }).success
    ).toBe(false)
    expect(
      automationStepSchema.safeParse({ id: 'x', type: 'createFolder', params: { path: '' } })
        .success
    ).toBe(false)
    expect(
      automationStepSchema.safeParse({
        id: 'x',
        type: 'copyFile',
        params: { targetDir: 'C:/x', sources: 'nope' }
      }).success
    ).toBe(false)
  })

  it('hata politikasını skip olarak parse eder', () => {
    expect(
      automationStepSchema.parse({
        id: 'x',
        type: 'createFolder',
        onError: 'skip',
        params: { path: 'C:/new' }
      }).onError
    ).toBe('skip')
  })
})
