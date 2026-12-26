import { app } from 'electron'
import { join } from 'path'

export interface MigrationDirEnv {
  isPackaged: boolean
  resourcesPath: string
  cwd: string
}

/**
 * Dev modunda migration'lar proje kökündeki `drizzle/` klasöründen (cwd),
 * paketlenmiş uygulamada `process.resourcesPath/drizzle` klasöründen okunur.
 * Bağımlılıklar isteğe bağlı enjekte edilebilir; verilmezse Electron `app` ve
 * `process` değerleri kullanılır (Vitest'te Electron `app` olmadan da çalışır).
 */
export function resolveMigrationsDir(env: Partial<MigrationDirEnv> = {}): string {
  const isPackaged =
    env.isPackaged ?? (typeof app?.isPackaged === 'boolean' ? app.isPackaged : false)
  if (isPackaged) {
    const resourcesPath = env.resourcesPath ?? process.resourcesPath
    return join(resourcesPath, 'drizzle')
  }
  return join(env.cwd ?? process.cwd(), 'drizzle')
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
