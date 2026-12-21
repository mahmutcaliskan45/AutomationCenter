import { app } from 'electron'
import { join } from 'path'

/**
 * Dev modunda migration'lar proje kökündeki `drizzle/` klasöründen,
 * paketlenmiş uygulamada `process.resourcesPath/drizzle` klasöründen okunur.
 */
function resolveMigrationsDir(): string {
  const isPackaged = typeof app?.isPackaged === 'boolean' ? app.isPackaged : false
  return isPackaged ? join(process.resourcesPath, 'drizzle') : join(process.cwd(), 'drizzle')
}

/**
 * Uygulama veri yollarının tek kaynağı.
 * Getter'lar tembel çalışır; böylece Electron `app` hazır olmadan (örn. Vitest)
 * yalnızca `migrationsDir` gibi Electron'a bağlı olmayan yollar okunabilir.
 */
export const appPaths = {
  get userData(): string {
    return app.getPath('userData')
  },
  get dbPath(): string {
    return join(appPaths.userData, 'app.db')
  },
  get logsDir(): string {
    return join(appPaths.userData, 'logs')
  },
  get trashDir(): string {
    return join(appPaths.userData, 'trash')
  },
  get backupsDir(): string {
    return join(appPaths.userData, 'backups')
  },
  get migrationsDir(): string {
    return resolveMigrationsDir()
  }
} as const
