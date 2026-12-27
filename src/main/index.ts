import { app, shell, BrowserWindow } from 'electron'
import { homedir } from 'os'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { APP_ID, MAIN_WINDOW } from '../shared/constants'
import { DEFAULT_LANGUAGE, type Language, type SettingValues } from '../shared/schemas/settings'
import { closeDb, getDb } from './db/client'
import { resolveInitialLanguage } from './infra/installerLocale'
import { logger } from './infra/logger'
import { assertAllowed, configurePathGuard } from './infra/pathGuard'
import { registerIpcHandlers } from './ipc/register'
import { createSafeRootsRepo } from './repositories/safeRootsRepo'
import { createSettingsRepo } from './repositories/settingsRepo'
import { createAutomationRepo } from './repositories/automationRepo'
import { getHistoryService } from './ipc/history.ipc'
import { AUTOMATION_TEMPLATES } from '../shared/automationTemplates'

// Paketlenmiş uygulamada userData yolu %APPDATA%\automation-center olsun; Electron'un
// varsayılanı productName'dir (AutomationCenter). app.whenReady'den ve herhangi bir
// app.getPath çağrısından önce ayarlanmalıdır.
app.setName('automation-center')

// whenReady'de DB/registry'den belirlenen dil; ilk renderer karesi doğru dilde
// açılsın diye createWindow'da preload argümanı olarak aktarılır.
let initialLanguage: Language = DEFAULT_LANGUAGE

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: MAIN_WINDOW.width,
    height: MAIN_WINDOW.height,
    minWidth: MAIN_WINDOW.minWidth,
    minHeight: MAIN_WINDOW.minHeight,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#09090b',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      additionalArguments: [`--initial-language=${initialLanguage}`],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId(APP_ID)

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // Dosya günlüğü DB'den önce hazır olmalı.
  await logger.initialize()
  logger.info('[app] Uygulama başlatıldı', {
    version: app.getVersion(),
    userData: app.getPath('userData')
  })

  // Sanity: kullanıcı ana klasörü her zaman izinli olmalı.
  try {
    assertAllowed(homedir())
  } catch (error) {
    logger.error('[pathGuard] Ana klasör güvenlik kontrolü başarısız:', error)
  }

  try {
    // İlk çağrı bağlantıyı açar ve bekleyen migration'ları çalıştırır.
    const db = getDb()
    const safeRootsRepo = createSafeRootsRepo(db)
    configurePathGuard({ allowedRootsProvider: () => safeRootsRepo.resolveAll() })

    createAutomationRepo(db).seedTemplates(AUTOMATION_TEMPLATES)

    const settingsRepo = createSettingsRepo(db)

    // Dil, pencere oluşturulmadan önce belirlenmeli: önce DB'deki kayıtlı değer,
    // yoksa kurulumun yazdığı registry değeri, o da yoksa varsayılan (tr).
    const { language, source } = await resolveInitialLanguage(settingsRepo)
    initialLanguage = language
    logger.info(`[i18n] Dil ayarı belirlendi: ${language} (kaynak: ${source})`)

    if (settingsRepo.get<number>('trashRetentionDays') === undefined) {
      settingsRepo.set('trashRetentionDays', 14)
    }
    const logLevel = settingsRepo.get<SettingValues['logLevel']>('logLevel')
    if (logLevel) logger.setLevel(logLevel)
    try {
      const removed = getHistoryService().purgeExpired()
      logger.info(`[trash] Başlangıç temizliği tamamlandı: ${removed} öğe kaldırıldı`)
    } catch (error) {
      logger.error('[trash] Süresi dolmuş öğeler temizlenemedi:', error)
    }
  } catch (error) {
    // DB hatası uygulamanın açılmasını engellemez; pencere yine de açılır.
    logger.error('[db] Veritabanı başlatılamadı:', error)
  }

  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  try {
    closeDb()
  } catch (error) {
    logger.error('[db] Veritabanı kapatılırken hata:', error)
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
