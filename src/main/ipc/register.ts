import { app, ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { registerSafeRootsIpc } from './safeRoots.ipc'
import { registerSettingsIpc } from './settings.ipc'

export function registerIpcHandlers(): void {
  ipcMain.handle(IPC.appGetVersion, () => app.getVersion())
  registerSettingsIpc()
  registerSafeRootsIpc()
}
