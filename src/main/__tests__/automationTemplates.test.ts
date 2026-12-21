import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AUTOMATION_TEMPLATES, cloneTemplateDefinition } from '../../shared/automationTemplates'
import { createDb, type DbHandle } from '../db/client'
import { createAutomationRepo } from '../repositories/automationRepo'

describe('automation templates', () => {
  let handle: DbHandle
  beforeEach(() => {
    handle = createDb(':memory:')
  })
  afterEach(() => handle.close())

  it('dört sistem şablonu tanımlıdır', () => {
    expect(AUTOMATION_TEMPLATES).toHaveLength(4)
    expect(AUTOMATION_TEMPLATES.map((item) => item.name)).toEqual([
      'İndirilenler Klasörünü Düzenle',
      "PDF'leri Birleştir",
      'Günlük Yedek',
      'Yazılım Projesi Hazırla'
    ])
  })

  it('seed ilk çalıştırmada ekler, ikinci çalıştırmada çoğaltmaz', () => {
    const repo = createAutomationRepo(handle.db)
    expect(repo.seedTemplates(AUTOMATION_TEMPLATES)).toBe(4)
    expect(repo.seedTemplates(AUTOMATION_TEMPLATES)).toBe(0)
    expect(repo.list().filter((item) => item.id?.startsWith('template:'))).toHaveLength(4)
  })

  it('şablondan kopya yeni kimlikli bağımsız tanım üretir', () => {
    const source = AUTOMATION_TEMPLATES[0]
    const clone = cloneTemplateDefinition(source, 'new-uuid')
    expect(clone.id).toBe('new-uuid')
    expect(clone).not.toBe(source.definition)
    expect(clone.steps).not.toBe(source.definition.steps)
  })
})
