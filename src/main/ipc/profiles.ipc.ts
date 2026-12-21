import {
  BrowserWindow,
  dialog,
  ipcMain,
  type IpcMainInvokeEvent,
  type OpenDialogReturnValue
} from 'electron'
import { IPC } from '../../shared/ipc'
import {
  profileCheckInputSchema,
  profileIdSchema,
  profileRunOptionsSchema,
  profileUpdateRequestSchema,
  workProfileInputSchema
} from '../../shared/schemas/workProfiles'
import type { WorkProfile } from '../../shared/schemas/workProfiles'
import type { IpcResult } from '../../shared/types/api'
import type { ProfileService } from '../services/profileService'
import { getDb } from '../db/client'
import { logger } from '../infra/logger'
import { launcher } from '../infra/launcher'
import { createWorkProfilesRepo } from '../repositories/workProfilesRepo'
import { createProfileService } from '../services/profileService'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen hata'
}

function zodMessage(error: { issues: Array<{ message: string }> }): string {
  return error.issues.map((issue) => issue.message).join('; ')
}

function service(): ProfileService {
  return createProfileService({ repo: createWorkProfilesRepo(getDb()), launcher })
}

function failure<T>(scope: string, error: unknown): IpcResult<T> {
  logger.error(`${scope} Hata:`, error)
  return { ok: false, error: errorMessage(error) }
}

async function showPickAppDialog(event: IpcMainInvokeEvent): Promise<OpenDialogReturnValue> {
  const win = BrowserWindow.fromWebContents(event.sender)
  const options = {
    title: 'Uygulama seç',
    properties: ['openFile'] as Array<'openFile'>,
    filters: [{ name: 'Uygulamalar', extensions: ['exe', 'lnk', 'cmd', 'bat'] }]
  }
  return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
}

export function registerProfilesIpc(): void {
  ipcMain.handle(IPC.profilesList, (): IpcResult<WorkProfile[]> => {
    try {
      return { ok: true, data: service().list() }
    } catch (error) {
      return failure('[profiles:list]', error)
    }
  })

  ipcMain.handle(IPC.profilesGet, (_event, rawId: unknown): IpcResult<WorkProfile | null> => {
    const parsed = profileIdSchema.safeParse(rawId)
    if (!parsed.success)
      return { ok: false, error: `Geçersiz profil kimliği: ${zodMessage(parsed.error)}` }
    try {
      return { ok: true, data: service().get(parsed.data) ?? null }
    } catch (error) {
      return failure('[profiles:get]', error)
    }
  })

  ipcMain.handle(IPC.profilesCreate, (_event, rawProfile: unknown): IpcResult<WorkProfile> => {
    const parsed = workProfileInputSchema.safeParse(rawProfile)
    if (!parsed.success) return { ok: false, error: `Geçersiz profil: ${zodMessage(parsed.error)}` }
    try {
      return { ok: true, data: service().create(parsed.data) }
    } catch (error) {
      return failure('[profiles:create]', error)
    }
  })

  ipcMain.handle(
    IPC.profilesUpdate,
    (_event, rawId: unknown, rawProfile: unknown): IpcResult<WorkProfile> => {
      const parsed = profileUpdateRequestSchema.safeParse({ id: rawId, profile: rawProfile })
      if (!parsed.success)
        return { ok: false, error: `Geçersiz profil: ${zodMessage(parsed.error)}` }
      try {
        return { ok: true, data: service().update(parsed.data.id, parsed.data.profile) }
      } catch (error) {
        return failure('[profiles:update]', error)
      }
    }
  )

  ipcMain.handle(IPC.profilesDelete, (_event, rawId: unknown): IpcResult<{ deleted: boolean }> => {
    const parsed = profileIdSchema.safeParse(rawId)
    if (!parsed.success)
      return { ok: false, error: `Geçersiz profil kimliği: ${zodMessage(parsed.error)}` }
    try {
      service().delete(parsed.data)
      return { ok: true, data: { deleted: true } }
    } catch (error) {
      return failure('[profiles:delete]', error)
    }
  })

  ipcMain.handle(
    IPC.profilesCheck,
    async (
      _event,
      rawProfile: unknown
    ): Promise<IpcResult<Awaited<ReturnType<ReturnType<typeof service>['checkProfile']>>>> => {
      const parsed = profileCheckInputSchema.safeParse(rawProfile)
      if (!parsed.success)
        return { ok: false, error: `Geçersiz profil: ${zodMessage(parsed.error)}` }
      try {
        return { ok: true, data: await service().checkProfile(parsed.data as WorkProfile) }
      } catch (error) {
        return failure('[profiles:check]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.profilesRun,
    async (
      _event,
      rawProfile: unknown,
      rawOptions: unknown
    ): Promise<IpcResult<Awaited<ReturnType<ReturnType<typeof service>['runProfile']>>>> => {
      const parsedProfile = profileCheckInputSchema.safeParse(rawProfile)
      const parsedOptions = profileRunOptionsSchema.safeParse(rawOptions)
      if (!parsedProfile.success) {
        return { ok: false, error: `Geçersiz profil: ${zodMessage(parsedProfile.error)}` }
      }
      if (!parsedOptions.success) {
        return {
          ok: false,
          error: `Geçersiz çalıştırma seçeneği: ${zodMessage(parsedOptions.error)}`
        }
      }
      try {
        return {
          ok: true,
          data: await service().runProfile(parsedProfile.data as WorkProfile, parsedOptions.data)
        }
      } catch (error) {
        return failure('[profiles:run]', error)
      }
    }
  )

  ipcMain.handle(IPC.profilesPickApp, async (event): Promise<IpcResult<string | null>> => {
    try {
      const result = await showPickAppDialog(event)
      return { ok: true, data: result.canceled ? null : (result.filePaths[0] ?? null) }
    } catch (error) {
      return failure('[profiles:pick-app]', error)
    }
  })
}
