import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type DbHandle } from '../db/client'
import { createAutomationRepo } from '../repositories/automationRepo'
import type { AutomationDefinition } from '../../shared/schemas/automation'

const def: AutomationDefinition = {
  name: 'Repo test',
  description: 'description',
  variables: { source: 'C:/x' },
  steps: [{ id: 's', type: 'scanFolder', params: { dir: '${source}' } }]
}

describe('automationRepo', () => {
  let handle: DbHandle
  beforeEach(() => {
    handle = createDb(':memory:')
  })
  afterEach(() => handle.close())

  it('CRUD işlemlerinde JSON tanımını korur', () => {
    const repo = createAutomationRepo(handle.db, () => 123)
    const created = repo.create(def)
    const id = created.id!
    expect(id).toBeTruthy()
    expect(repo.get(id)).toEqual(created)
    expect(repo.list()).toEqual([created])
    const updated = repo.update(id, { ...def, name: 'Updated' })
    expect(updated).toMatchObject({ id, name: 'Updated' })
    expect(repo.delete(id)).toBe(true)
    expect(repo.get(id)).toBeUndefined()
    expect(repo.delete(id)).toBe(false)
  })
})
