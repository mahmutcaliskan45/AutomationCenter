import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type DbHandle } from '../db/client'
import { createWorkProfilesRepo, type WorkProfilesRepo } from '../repositories/workProfilesRepo'

const sample = {
  id: 'profile-1',
  name: 'Geliştirme',
  description: 'Proje ortamı',
  actions: [
    { type: 'launchApp' as const, name: 'Code', args: ['--new-window'] },
    { type: 'openUrl' as const, url: 'https://example.com' }
  ]
}

describe('workProfilesRepo', () => {
  let handle: DbHandle
  let repo: WorkProfilesRepo

  beforeEach(() => {
    handle = createDb(':memory:')
    repo = createWorkProfilesRepo(handle.db)
  })

  afterEach(() => handle.close())

  it('creates, lists and reads profiles with parsed action JSON', () => {
    repo.create(sample)

    expect(repo.list()).toEqual([sample])
    expect(repo.getById(sample.id)).toEqual(sample)
    expect(repo.getById('unknown')).toBeUndefined()
  })

  it('lists profiles alphabetically by name', () => {
    repo.create({ ...sample, id: 'z', name: 'Zeta' })
    repo.create({ ...sample, id: 'a', name: 'Alpha' })
    expect(repo.list().map((profile) => profile.name)).toEqual(['Alpha', 'Zeta'])
  })

  it('updates profile fields and serialized actions', () => {
    repo.create(sample)
    const updated = {
      name: 'Yazı alanı',
      description: 'Yeni açıklama',
      actions: [{ type: 'openFolder' as const, path: 'C:\\Users\\Test\\Documents' }]
    }

    repo.update(sample.id, updated, 1234)

    expect(repo.getById(sample.id)).toEqual({ id: sample.id, ...updated })
  })

  it('deletes a profile', () => {
    repo.create(sample)
    repo.delete(sample.id)
    expect(repo.list()).toEqual([])
  })

  it('allows launch history for profiles that have since been removed', () => {
    repo.recordLaunch({
      id: 'launch-orphan',
      profileId: null,
      profileName: 'Deleted profile',
      launchedAt: 300,
      status: 'failed',
      missingAppsJson: '[]'
    })
    expect(repo.listLaunches()).toMatchObject([{ profileId: null, profileName: 'Deleted profile' }])
  })

  it('records launch history newest first and applies limit', () => {
    repo.recordLaunch({
      id: 'launch-1',
      profileId: sample.id,
      profileName: sample.name,
      launchedAt: 100,
      status: 'success',
      missingAppsJson: '[]'
    })
    repo.recordLaunch({
      id: 'launch-2',
      profileId: sample.id,
      profileName: sample.name,
      launchedAt: 200,
      status: 'partial',
      missingAppsJson: '[{"name":"Missing"}]'
    })

    expect(repo.listLaunches(1)).toEqual([
      {
        id: 'launch-2',
        profileId: sample.id,
        profileName: sample.name,
        launchedAt: 200,
        status: 'partial',
        missingAppsJson: '[{"name":"Missing"}]'
      }
    ])
    expect(repo.listLaunches()).toHaveLength(2)
  })
})
