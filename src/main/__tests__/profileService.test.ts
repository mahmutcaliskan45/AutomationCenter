import { homedir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WorkProfile } from '../../shared/schemas/workProfiles'
import { configurePathGuard, resetPathGuard } from '../infra/pathGuard'
import type { Launcher } from '../infra/launcher'
import { createWorkProfilesRepo, type WorkProfilesRepo } from '../repositories/workProfilesRepo'
import { createProfileService, type ProfileService } from '../services/profileService'
import { createDb, type DbHandle } from '../db/client'

function createMockLauncher(overrides: Partial<Launcher> = {}): Launcher {
  return {
    checkAppInstalled: vi.fn(async () => ({ found: true, resolvedPath: 'C:\\Apps\\app.exe' })),
    launchApp: vi.fn(async () => undefined),
    openFolder: vi.fn(async () => undefined),
    openDocument: vi.fn(async () => undefined),
    openUrl: vi.fn(async () => undefined),
    openTerminal: vi.fn(async () => undefined),
    ...overrides
  }
}

describe('profileService', () => {
  let handle: DbHandle
  let repo: WorkProfilesRepo
  let launcher: Launcher
  let service: ProfileService

  beforeEach(() => {
    handle = createDb(':memory:')
    repo = createWorkProfilesRepo(handle.db)
    launcher = createMockLauncher()
    configurePathGuard({ homeDir: homedir(), systemDrive: 'C:' })
    service = createProfileService({
      repo,
      launcher,
      createId: vi.fn(() => 'generated-id'),
      now: () => 1234
    })
  })

  afterEach(() => {
    handle.close()
    resetPathGuard()
  })

  it('performs CRUD and generates a profile id', () => {
    const created = service.create({ name: 'Dev', actions: [] })
    expect(created).toEqual({ id: 'generated-id', name: 'Dev', actions: [] })
    expect(service.list()).toEqual([created])
    expect(service.get(created.id)).toEqual(created)

    const updated = service.update(created.id, { name: 'Docs', actions: [] })
    expect(updated).toEqual({ id: created.id, name: 'Docs', actions: [] })
    service.delete(created.id)
    expect(service.get(created.id)).toBeUndefined()
  })

  it('rejects invalid action types and non-http URL values in CRUD', () => {
    expect(() => service.create({ name: 'bad', actions: [{ type: 'unknown' }] as never })).toThrow(
      /Geçersiz profil/
    )
    expect(() =>
      service.create({
        name: 'bad URL',
        actions: [{ type: 'openUrl', url: 'file:///C:/test' }] as never
      })
    ).toThrow(/http/)
  })

  it('checks and reports a missing app', async () => {
    const missingLauncher = createMockLauncher({
      checkAppInstalled: vi.fn(async () => ({ found: false }))
    })
    const checker = createProfileService({ repo, launcher: missingLauncher })
    const result = await checker.checkProfile({
      id: 'p',
      name: 'Dev',
      actions: [{ type: 'launchApp', name: 'missing.exe' }]
    })

    expect(result).toEqual({
      ok: false,
      missingApps: [{ name: 'missing.exe' }],
      invalidActions: []
    })
  })

  it('marks a pathGuard-outside folder as invalid', async () => {
    const result = await service.checkProfile({
      id: 'p',
      name: 'Dev',
      actions: [{ type: 'openFolder', path: 'C:\\Windows\\System32' }]
    })
    expect(result.ok).toBe(false)
    expect(result.invalidActions[0]).toContain('Yasak')
  })

  it('rejects non-http URL during profile check', async () => {
    const profile = {
      id: 'p',
      name: 'Dev',
      actions: [{ type: 'openUrl', url: 'javascript:alert(1)' }]
    } as unknown as WorkProfile
    const result = await service.checkProfile(profile)
    expect(result.ok).toBe(false)
    expect(result.invalidActions[0]).toContain('http')
    expect(launcher.openUrl).not.toHaveBeenCalled()
  })

  it('runs valid actions in profile order and persists success history', async () => {
    const profile = service.create({
      name: 'Dev',
      actions: [
        { type: 'launchApp', name: 'code' },
        { type: 'openFolder', path: join(homedir(), 'Projects') },
        { type: 'openUrl', url: 'https://example.com' },
        { type: 'openTerminal', cwd: homedir() }
      ]
    })

    const result = await service.runProfile(profile)

    expect(launcher.launchApp).toHaveBeenCalledWith('C:\\Apps\\app.exe', [])
    expect(launcher.openFolder).toHaveBeenCalledWith(join(homedir(), 'Projects'))
    expect(launcher.openUrl).toHaveBeenCalledWith('https://example.com')
    expect(launcher.openTerminal).toHaveBeenCalledWith(homedir())
    expect(result).toMatchObject({ ok: true, started: 4, failed: 0 })
    expect(result.details.map((detail) => detail.index)).toEqual([0, 1, 2, 3])
    expect(repo.listLaunches()).toHaveLength(1)
    expect(repo.listLaunches()[0]).toMatchObject({ status: 'success', profileId: profile.id })
  })

  it('does not execute when apps are missing and skipMissing is false', async () => {
    const missingLauncher = createMockLauncher({
      checkAppInstalled: vi.fn(async () => ({ found: false }))
    })
    const runner = createProfileService({ repo, launcher: missingLauncher })
    const profile = runner.create({
      name: 'Missing',
      actions: [{ type: 'launchApp', name: 'no-app' }]
    })

    const result = await runner.runProfile(profile)

    expect(result).toMatchObject({
      ok: false,
      started: 0,
      failed: 0,
      missingApps: [{ name: 'no-app' }]
    })
    expect(missingLauncher.launchApp).not.toHaveBeenCalled()
    expect(repo.listLaunches()[0].status).toBe('missing')
  })

  it('skips missing apps and proceeds with remaining actions when requested', async () => {
    const mixedLauncher = createMockLauncher({
      checkAppInstalled: vi.fn(async (value) =>
        value === 'missing' ? { found: false } : { found: true, resolvedPath: 'C:\\Apps\\ok.exe' }
      )
    })
    const runner = createProfileService({ repo, launcher: mixedLauncher })
    const profile = runner.create({
      name: 'Mixed',
      actions: [
        { type: 'launchApp', name: 'missing' },
        { type: 'openUrl', url: 'https://example.com' }
      ]
    })

    const result = await runner.runProfile(profile, { skipMissing: true })

    expect(result).toMatchObject({
      ok: false,
      started: 1,
      failed: 0,
      missingApps: [{ name: 'missing' }]
    })
    expect(result.details.map((detail) => detail.status)).toEqual(['skipped', 'started'])
    expect(mixedLauncher.openUrl).toHaveBeenCalledOnce()
    expect(repo.listLaunches()[0].status).toBe('partial')
  })

  it('continues to later actions after a launcher error', async () => {
    const partialLauncher = createMockLauncher({
      openFolder: vi.fn(async () => {
        throw new Error('folder failed')
      })
    })
    const runner = createProfileService({ repo, launcher: partialLauncher })
    const profile = runner.create({
      name: 'Continue',
      actions: [
        { type: 'openFolder', path: join(homedir(), 'Projects') },
        { type: 'openUrl', url: 'https://example.com' }
      ]
    })

    const result = await runner.runProfile(profile)

    expect(result).toMatchObject({ ok: false, started: 1, failed: 1 })
    expect(partialLauncher.openUrl).toHaveBeenCalledOnce()
    expect(repo.listLaunches()[0].status).toBe('partial')
  })

  it('rejects a terminal working directory outside the allowed roots', async () => {
    const result = await service.checkProfile({
      id: 'terminal',
      name: 'Terminal',
      actions: [{ type: 'openTerminal', cwd: 'C:\\Program Files' }]
    })
    expect(result.ok).toBe(false)
    expect(result.invalidActions[0]).toContain('Yasak')
  })

  it('rejects updates for a profile that does not exist', () => {
    expect(() => service.update('unknown', { name: 'Missing', actions: [] })).toThrow(/bulunamadı/)
  })

  it('supports document opening through the injected launcher', async () => {
    const profile: WorkProfile = {
      id: 'doc',
      name: 'Document',
      actions: [{ type: 'openDocument', path: join(homedir(), 'notes.txt') }]
    }
    const result = await service.runProfile(profile)
    expect(result.started).toBe(1)
    expect(launcher.openDocument).toHaveBeenCalledWith(join(homedir(), 'notes.txt'))
  })
})
