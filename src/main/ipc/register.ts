import { app, ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { registerFilesIpc } from './files.ipc'
import { registerProfilesIpc } from './profiles.ipc'
import { registerPdfIpc } from './pdf.ipc'
import { registerSafeRootsIpc } from './safeRoots.ipc'
import { registerSettingsIpc } from './settings.ipc'
import { registerAutomationsIpc } from './automations.ipc'

export function registerIpcHandlers(): void {
  ipcMain.handle(IPC.appGetVersion, () => app.getVersion())
  registerSettingsIpc()
  registerSafeRootsIpc()
  registerFilesIpc()
  registerProfilesIpc()
  registerPdfIpc()
  registerAutomationsIpc()
}
