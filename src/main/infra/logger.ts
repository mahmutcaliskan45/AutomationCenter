import { mkdirSync } from 'fs'
import { join } from 'path'
import { inspect } from 'util'

export type LogLevel = 'error' | 'warn' | 'info' | 'debug'

const LOG_LEVELS: readonly LogLevel[] = ['error', 'warn', 'info', 'debug']
const MAX_LOG_FILE_SIZE = 5 * 1024 * 1024

interface LogBackend {
  info: (message: string) => void
  warn: (message: string) => void
  error: (message: string) => void
  debug: (message: string) => void
}

interface ElectronLogLike {
  info: (...args: unknown[]) => void
  warn: (...args: unknown[]) => void
  error: (...args: unknown[]) => void
  debug: (...args: unknown[]) => void
  transports: {
    file: {
      resolvePathFn: (vars: unknown) => string
      maxSize: number
      level: string
    }
    console: {
      level: string
    }
  }
}

const consoleBackend: LogBackend = {
  info: (message) => console.log(message),
  warn: (message) => console.warn(message),
  error: (message) => console.error(message),
  debug: (message) => console.debug(message)
}

let backend: LogBackend = consoleBackend
let electronLog: ElectronLogLike | undefined
let currentLevel: LogLevel = 'info'
let initPromise: Promise<void> | undefined

export function isLogLevel(value: unknown): value is LogLevel {
  return typeof value === 'string' && (LOG_LEVELS as readonly string[]).includes(value)
}

function isElectronMainProcess(): boolean {
  const processType = (process as NodeJS.Process & { type?: string }).type
  return processType === 'browser'
}

function serializeMeta(meta: unknown): string {
  if (typeof meta === 'string') return meta
  if (
    typeof meta === 'number' ||
    typeof meta === 'boolean' ||
    typeof meta === 'bigint' ||
    meta === null
  ) {
    return String(meta)
  }
  try {
    const json = JSON.stringify(meta)
    if (json !== undefined) return json
  } catch {
    // döngüsel referans vb. → inspect'e düş
  }
  return inspect(meta, { depth: 4, breakLength: Infinity })
}

function formatMessage(message: unknown, meta?: unknown): string {
  const text =
    typeof message === 'string'
      ? message
      : message instanceof Error
        ? (message.stack ?? `${message.name}: ${message.message}`)
        : serializeMeta(message)

  if (meta === undefined) return text
  if (meta instanceof Error) {
    return `${text}\n${meta.stack ?? `${meta.name}: ${meta.message}`}`
  }
  return `${text} ${serializeMeta(meta)}`
}

async function doInitialize(): Promise<void> {
  if (!isElectronMainProcess()) {
    // Test / saf Node ortamı: Electron yok, sadece konsola yaz.
    backend = consoleBackend
    return
  }

  try {
    const electronLogModule = await import('electron-log/main')
    const log = ((electronLogModule as unknown as { default?: ElectronLogLike }).default ??
      electronLogModule) as unknown as ElectronLogLike
    const { appPaths } = await import('./appPaths')

    const logsDir = appPaths.logsDir
    mkdirSync(logsDir, { recursive: true })

    log.transports.file.resolvePathFn = () => join(logsDir, 'main.log')
    log.transports.file.maxSize = MAX_LOG_FILE_SIZE
    log.transports.file.level = currentLevel
    log.transports.console.level = currentLevel

    electronLog = log
    backend = {
      info: (message) => log.info(message),
      warn: (message) => log.warn(message),
      error: (message) => log.error(message),
      debug: (message) => log.debug(message)
    }
  } catch (error) {
    console.warn('[logger] electron-log başlatılamadı; konsol moduna düşüldü:', error)
    electronLog = undefined
    backend = consoleBackend
  }
}

/** Dosya günlüğünü kurar. Birden fazla çağrıda güvenlidir (idempotent). */
export function initialize(): Promise<void> {
  if (!initPromise) initPromise = doInitialize()
  return initPromise
}

/** Çalışma zamanında log seviyesini günceller (ör. settingsRepo 'logLevel'). */
export function setLevel(level: LogLevel): void {
  if (!isLogLevel(level)) return
  currentLevel = level
  if (electronLog) {
    electronLog.transports.file.level = level
    electronLog.transports.console.level = level
  }
}

export function getLevel(): LogLevel {
  return currentLevel
}

export const logger = {
  initialize,
  setLevel,
  getLevel,
  info(message: string, meta?: unknown): void {
    backend.info(formatMessage(message, meta))
  },
  warn(message: string, meta?: unknown): void {
    backend.warn(formatMessage(message, meta))
  },
  error(message: string, meta?: unknown): void {
    backend.error(formatMessage(message, meta))
  },
  debug(message: string, meta?: unknown): void {
    backend.debug(formatMessage(message, meta))
  }
}
