import { randomUUID } from 'crypto'
import {
  profileActionSchema,
  workProfileInputSchema,
  type ProfileAction,
  type ProfileCheckResult,
  type ProfileRunDetail,
  type ProfileRunOptions,
  type ProfileRunResult,
  type WorkProfile,
  type WorkProfileInput
} from '../../shared/schemas/workProfiles'
import * as pathGuard from '../infra/pathGuard'
import type { Launcher } from '../infra/launcher'
import type { ProfileLaunchInput, WorkProfilesRepo } from '../repositories/workProfilesRepo'

export interface ProfileService {
  list: () => WorkProfile[]
  get: (id: string) => WorkProfile | undefined
  create: (profile: WorkProfileInput) => WorkProfile
  update: (id: string, profile: WorkProfileInput) => WorkProfile
  delete: (id: string) => void
  checkProfile: (profile: WorkProfile) => Promise<ProfileCheckResult>
  runProfile: (profile: WorkProfile, options?: ProfileRunOptions) => Promise<ProfileRunResult>
}

export interface ProfileServiceDeps {
  repo: WorkProfilesRepo
  launcher: Launcher
  assertAllowed?: (path: string) => void
  now?: () => number
  createId?: () => string
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen hata'
}

function assertProfileInput(value: unknown): WorkProfileInput {
  const parsed = workProfileInputSchema.safeParse(value)
  if (!parsed.success) {
    throw new TypeError(
      `Geçersiz profil: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`
    )
  }
  return parsed.data
}

function missingKey(app: { name: string; path?: string }): string {
  return `${app.name}\0${app.path ?? ''}`
}

export function createProfileService(deps: ProfileServiceDeps): ProfileService {
  const assertAllowed = deps.assertAllowed ?? pathGuard.assertAllowed
  const now = deps.now ?? Date.now
  const createId = deps.createId ?? randomUUID

  function list(): WorkProfile[] {
    return deps.repo.list()
  }

  function get(id: string): WorkProfile | undefined {
    return deps.repo.getById(id)
  }

  function create(profileValue: WorkProfileInput): WorkProfile {
    const profile = assertProfileInput(profileValue)
    const result: WorkProfile = { ...profile, id: createId() }
    deps.repo.create(result)
    return result
  }

  function update(id: string, profileValue: WorkProfileInput): WorkProfile {
    const existing = deps.repo.getById(id)
    if (!existing) throw new Error(`Çalışma profili bulunamadı: ${id}`)
    const profile = assertProfileInput(profileValue)
    deps.repo.update(id, profile, now())
    return { ...profile, id }
  }

  function remove(id: string): void {
    deps.repo.delete(id)
  }

  async function checkProfile(profile: WorkProfile): Promise<ProfileCheckResult> {
    const missingApps: ProfileCheckResult['missingApps'] = []
    const invalidActions: string[] = []

    for (const [index, rawAction] of (profile.actions as unknown[]).entries()) {
      const parsed = profileActionSchema.safeParse(rawAction)
      if (!parsed.success) {
        invalidActions.push(
          `${index + 1}. adım: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`
        )
        continue
      }

      const action = parsed.data
      try {
        if (action.type === 'launchApp') {
          const installed = await deps.launcher.checkAppInstalled(action.path ?? action.name)
          if (!installed.found) {
            missingApps.push({ name: action.name, ...(action.path ? { path: action.path } : {}) })
          }
        } else if (action.type === 'openFolder' || action.type === 'openDocument') {
          assertAllowed(action.path)
        } else if (action.type === 'openTerminal' && action.cwd) {
          assertAllowed(action.cwd)
        }
      } catch (error) {
        invalidActions.push(`${index + 1}. adım (${action.type}): ${errorText(error)}`)
      }
    }

    return {
      ok: missingApps.length === 0 && invalidActions.length === 0,
      missingApps,
      invalidActions
    }
  }

  async function runProfile(
    profile: WorkProfile,
    options: ProfileRunOptions = {}
  ): Promise<ProfileRunResult> {
    const check = await checkProfile(profile)
    const details: ProfileRunDetail[] = []
    const launchedAt = now()
    const missingKeys = new Set(check.missingApps.map(missingKey))

    if (check.invalidActions.length > 0) {
      details.push(
        ...check.invalidActions.map((message, index) => ({
          index: Math.max(0, Number(message.match(/^(\d+)\./)?.[1] ?? index + 1) - 1),
          type: 'invalid',
          status: 'failed' as const,
          message
        }))
      )
      const result = {
        ok: false,
        started: 0,
        failed: check.invalidActions.length,
        missingApps: check.missingApps,
        details
      }
      recordRun(profile, result, launchedAt, 'failed')
      return result
    }

    if (check.missingApps.length > 0 && !options.skipMissing) {
      for (const app of check.missingApps) {
        details.push({
          index: profile.actions.findIndex(
            (action) =>
              action.type === 'launchApp' &&
              missingKey({ name: action.name, path: action.path }) === missingKey(app)
          ),
          type: 'launchApp',
          status: 'skipped',
          message: `Uygulama bulunamadı: ${app.name}`
        })
      }
      const result = { ok: false, started: 0, failed: 0, missingApps: check.missingApps, details }
      recordRun(profile, result, launchedAt, 'missing')
      return result
    }

    let started = 0
    let failed = 0
    for (const [index, action] of profile.actions.entries()) {
      if (
        action.type === 'launchApp' &&
        missingKeys.has(missingKey({ name: action.name, path: action.path }))
      ) {
        details.push({
          index,
          type: action.type,
          status: 'skipped',
          message: `Uygulama bulunamadı: ${action.name}`
        })
        continue
      }

      try {
        await runAction(action)
        started += 1
        details.push({ index, type: action.type, status: 'started', message: 'Başlatıldı' })
      } catch (error) {
        failed += 1
        details.push({ index, type: action.type, status: 'failed', message: errorText(error) })
      }
    }

    const result = {
      ok: failed === 0 && check.missingApps.length === 0,
      started,
      failed,
      missingApps: check.missingApps,
      details
    }
    const status = result.ok ? 'success' : started > 0 ? 'partial' : 'failed'
    recordRun(profile, result, launchedAt, status)
    return result
  }

  async function runAction(action: ProfileAction): Promise<void> {
    switch (action.type) {
      case 'launchApp': {
        const check = await deps.launcher.checkAppInstalled(action.path ?? action.name)
        if (!check.found || !check.resolvedPath)
          throw new Error(`Uygulama bulunamadı: ${action.name}`)
        await deps.launcher.launchApp(check.resolvedPath, action.args ?? [])
        break
      }
      case 'openFolder':
        assertAllowed(action.path)
        await deps.launcher.openFolder(action.path)
        break
      case 'openDocument':
        assertAllowed(action.path)
        await deps.launcher.openDocument(action.path)
        break
      case 'openUrl':
        await deps.launcher.openUrl(action.url)
        break
      case 'openTerminal':
        if (action.cwd) assertAllowed(action.cwd)
        await deps.launcher.openTerminal(action.cwd)
        break
    }
  }

  function recordRun(
    profile: WorkProfile,
    result: ProfileRunResult,
    launchedAt: number,
    status: string
  ): void {
    const launch: ProfileLaunchInput = {
      id: createId(),
      profileId: profile.id,
      profileName: profile.name,
      launchedAt,
      status,
      missingAppsJson: JSON.stringify(result.missingApps)
    }
    deps.repo.recordLaunch(launch)
  }

  return { list, get, create, update, delete: remove, checkProfile, runProfile }
}
