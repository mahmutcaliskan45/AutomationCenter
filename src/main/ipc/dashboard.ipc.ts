import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import type { DashboardOverview, IpcResult } from '../../shared/types/api'
import { getDb } from '../db/client'
import { appPaths } from '../infra/appPaths'
import { logger } from '../infra/logger'
import { createTrashService } from '../infra/trash'
import { createAutomationRepo } from '../repositories/automationRepo'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createRunRepo } from '../repositories/runRepo'
import { createWorkProfilesRepo } from '../repositories/workProfilesRepo'
import { createDashboardService, type DashboardService } from '../services/dashboardService'

let service: DashboardService | undefined

export function getDashboardService(): DashboardService {
  if (service) return service
  const db = getDb()
  service = createDashboardService({
    automationRepo: createAutomationRepo(db),
    workProfilesRepo: createWorkProfilesRepo(db),
    runRepo: createRunRepo(db),
    operationsRepo: createOperationsRepo(db),
    trash: createTrashService({ trashDir: appPaths.trashDir })
  })
  return service
}

export function registerDashboardIpc(): void {
  // Girdi parametresi yoktur; tek çağrı tutarlı bir anlık görüntü döndürür.
  ipcMain.handle(IPC.dashboardGetOverview, async (): Promise<IpcResult<DashboardOverview>> => {
    try {
      return { ok: true, data: await getDashboardService().getOverview() }
    } catch (error) {
      logger.error('[dashboard:get-overview] Hata:', error)
      return { ok: false, error: error instanceof Error ? error.message : 'Bilinmeyen hata' }
    }
  })
}
