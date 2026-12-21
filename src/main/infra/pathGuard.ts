import { realpathSync } from 'fs'
import { homedir } from 'os'
import { isAbsolute, join, normalize, parse, resolve, sep } from 'path'
import { PathGuardError } from './errors'
import { logger } from './logger'

const IS_WINDOWS = process.platform === 'win32'
const MAX_SAFE_PATH_LENGTH = 260

export interface PathGuardOptions {
  /** Kullanıcı ana klasörü (varsayılan: os.homedir()). */
  homeDir?: string
  /** Sistem sürücüsü, 'C:' veya 'C:\\' (varsayılan: process.env.SystemDrive ?? 'C:'). */
  systemDrive?: string
  /** Egemen yasak kökler (varsayılan listedeki değerlerin yerine geçer). */
  forbiddenRoots?: string[]
  /** homedir'e ek olarak izin verilen sabit kökler. */
  allowedRoots?: string[]
  /** Çağrı anında ek izinli kökler döndüren sağlayıcı (ör. DB safe_roots). */
  allowedRootsProvider?: () => string[]
}

interface ResolvedConfig {
  homeDir: string
  forbiddenRoots: string[]
  allowedRoots: string[]
  allowedRootsProvider?: () => string[]
}

let config: ResolvedConfig | undefined
const realRootCache = new Map<string, string>()

function defaultSystemDrive(): string {
  const envDrive = process.env.SystemDrive
  if (envDrive && /^[A-Za-z]:[\\/]?$/.test(envDrive)) {
    return envDrive.replace(/[\\/]+$/, '')
  }
  return 'C:'
}

function toDriveRoot(drive: string): string {
  const trimmed = drive.replace(/[\\/]+$/, '')
  if (/^[A-Za-z]:$/.test(trimmed)) return `${trimmed}${sep}`
  return drive
}

function buildConfig(options: PathGuardOptions = {}): ResolvedConfig {
  const homeDir = resolve(options.homeDir ?? homedir())
  const driveRoot = toDriveRoot(options.systemDrive ?? defaultSystemDrive())
  const forbiddenRoots = options.forbiddenRoots ?? [
    driveRoot,
    join(driveRoot, 'Windows'),
    join(driveRoot, 'Program Files'),
    join(driveRoot, 'Program Files (x86)'),
    join(driveRoot, 'ProgramData'),
    join(homeDir, 'AppData', 'Roaming', 'Microsoft'),
    join(homeDir, 'AppData', 'Local', 'Microsoft')
  ]
  return {
    homeDir,
    forbiddenRoots,
    allowedRoots: options.allowedRoots ?? [],
    allowedRootsProvider: options.allowedRootsProvider
  }
}

function getConfig(): ResolvedConfig {
  if (!config) config = buildConfig()
  return config
}

/** pathGuard yapılandırmasını değiştirir (testler ve uygulama başlangıcı için). */
export function configurePathGuard(options: PathGuardOptions): void {
  config = buildConfig(options)
  realRootCache.clear()
}

/** Yapılandırmayı varsayılana döndürür. */
export function resetPathGuard(): void {
  config = undefined
  realRootCache.clear()
}

/** Windows karşılaştırması için yol normalizasyonu: ayırıcılar normalize, sondaki ayırıcı atılır, küçük harf. */
function canonicalize(targetPath: string): string {
  let normalized = normalize(targetPath)
  const root = parse(normalized).root
  while (normalized.length > root.length && normalized.endsWith(sep)) {
    normalized = normalized.slice(0, -1)
  }
  return IS_WINDOWS ? normalized.toLowerCase() : normalized
}

function samePath(a: string, b: string): boolean {
  return canonicalize(a) === canonicalize(b)
}

function isWithin(parent: string, child: string): boolean {
  const parentCanon = canonicalize(parent)
  const childCanon = canonicalize(child)
  if (childCanon === parentCanon) return true
  const prefix = parentCanon.endsWith(sep) ? parentCanon : `${parentCanon}${sep}`
  return childCanon.startsWith(prefix)
}

/**
 * Yasak kök kontrolü. Sürücü kökü ('C:\') yalnızca kendisi yasaktır;
 * altındaki homedir gibi izinli alanları kapsamaz.
 */
function isForbidden(targetCanonical: string, forbiddenRoots: string[]): boolean {
  for (const forbidden of forbiddenRoots) {
    const forbiddenCanon = canonicalize(forbidden)
    const forbiddenRoot = canonicalize(parse(forbidden).root)
    if (forbiddenCanon === forbiddenRoot) {
      if (targetCanonical === forbiddenCanon) return true
      continue
    }
    if (isWithin(forbiddenCanon, targetCanonical)) return true
  }
  return false
}

function isUncPath(targetPath: string): boolean {
  return /^[\\/]{2}/.test(targetPath)
}

function realPathOfRoot(root: string): string {
  const cached = realRootCache.get(root)
  if (cached) return cached
  let real: string
  try {
    real = realpathSync.native(root)
  } catch {
    real = root
  }
  realRootCache.set(root, real)
  return real
}

/**
 * Hedefin (yoksa en yakın mevcut üst klasörünün) gerçek yolunu çözer.
 * Sembolik bağlantı/junction kaçışlarını yakalamak için kullanılır.
 */
function resolveRealPath(targetPath: string): string {
  const tail: string[] = []
  let current = resolve(targetPath)

  for (;;) {
    try {
      const real = realpathSync.native(current)
      return tail.length > 0 ? join(real, ...tail.reverse()) : real
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error
      const parent = resolve(current, '..')
      const parsed = parse(current)
      if (parent === current || parent === parsed.root) {
        // Köke kadar hiçbir bileşen yoksa (ör. henüz olmayan sürücü) mevcut yolu koru.
        return resolve(targetPath)
      }
      tail.push(current.slice(parent.length).replace(/^[\\/]+/, ''))
      current = parent
    }
  }
}

function allowedRootsFor(cfg: ResolvedConfig): string[] {
  const roots = [cfg.homeDir, ...cfg.allowedRoots]
  if (cfg.allowedRootsProvider) {
    roots.push(...cfg.allowedRootsProvider())
  }
  return roots
}

function checkPath(targetPath: string, roots: string[], cfg: ResolvedConfig): string {
  // 1) Girdi doğrulaması
  if (typeof targetPath !== 'string' || targetPath.trim().length === 0) {
    throw new PathGuardError('INVALID_PATH', 'Geçersiz yol: boş veya metin değil')
  }
  if (targetPath.includes('\0')) {
    throw new PathGuardError('INVALID_PATH', 'Geçersiz yol: null karakteri içeriyor', targetPath)
  }
  if (isUncPath(targetPath)) {
    throw new PathGuardError(
      'INVALID_PATH',
      `UNC/ağ yolları kabul edilmez: ${targetPath}`,
      targetPath
    )
  }
  if (!isAbsolute(targetPath)) {
    throw new PathGuardError('INVALID_PATH', `Yol mutlak olmalı: ${targetPath}`, targetPath)
  }
  if (IS_WINDOWS && !/^[A-Za-z]:[\\/]/.test(targetPath)) {
    throw new PathGuardError(
      'INVALID_PATH',
      `Sürücü harfli mutlak Windows yolu gerekli: ${targetPath}`,
      targetPath
    )
  }

  const resolved = resolve(targetPath)
  const resolvedCanon = canonicalize(resolved)

  // 2) Uzun yol uyarısı (engellemez)
  if (resolved.length > MAX_SAFE_PATH_LENGTH) {
    logger.warn(`[pathGuard] Uzun yol (>${MAX_SAFE_PATH_LENGTH} karakter): ${resolved}`)
  }

  // 3) Lexical yasak/izin kontrolü (.. çözülmüş haliyle)
  if (isForbidden(resolvedCanon, cfg.forbiddenRoots)) {
    throw new PathGuardError(
      'FORBIDDEN_PATH',
      `Yasak yola erişim reddedildi: ${resolved}`,
      resolved
    )
  }
  if (!roots.some((root) => isWithin(root, resolved))) {
    throw new PathGuardError(
      'FORBIDDEN_PATH',
      `İzin verilen köklerin dışında: ${resolved}`,
      resolved
    )
  }

  // 4) Sembolik bağlantı / junction kaçış kontrolü
  let real: string
  try {
    real = resolveRealPath(resolved)
  } catch {
    throw new PathGuardError(
      'SYMLINK_ESCAPE',
      `Yolun gerçek konumu çözümlenemedi: ${resolved}`,
      resolved
    )
  }

  if (!samePath(real, resolved)) {
    const realCanon = canonicalize(real)
    const realForbidden = isForbidden(realCanon, cfg.forbiddenRoots)
    const realAllowed = roots.some((root) => isWithin(realPathOfRoot(root), real))
    if (realForbidden || !realAllowed) {
      throw new PathGuardError(
        'SYMLINK_ESCAPE',
        `Sembolik bağlantı izin verilen alanın dışına çıkıyor: ${resolved} → ${real}`,
        resolved
      )
    }
  }

  return resolved
}

/**
 * Yolu doğrular; izin verilmiyorsa PathGuardError fırlatır.
 * Hata asla yutulmaz.
 */
export function assertAllowed(targetPath: string): void {
  const cfg = getConfig()
  checkPath(targetPath, allowedRootsFor(cfg), cfg)
}

/** Yolu doğrular ve izin veriliyorsa true, PathGuardError durumunda false döner. */
export function isAllowed(targetPath: string): boolean {
  try {
    assertAllowed(targetPath)
    return true
  } catch (error) {
    if (error instanceof PathGuardError) return false
    throw error
  }
}

/** Birden fazla yolu sırayla doğrular; ilk geçersiz/yasak yolda fırlatır. */
export function assertAllowedMany(paths: string[]): void {
  if (!Array.isArray(paths)) {
    throw new PathGuardError('INVALID_PATH', 'Yol listesi bir dizi olmalı')
  }
  for (const targetPath of paths) {
    assertAllowed(targetPath)
  }
}

/** Belirtilen kök listesine göre doğrular; fırlatır. */
export function assertAllowedWithinRoots(targetPath: string, roots: string[]): void {
  checkPath(targetPath, roots, getConfig())
}

/** Belirtilen kök listesine göre doğrular; boolean döner. */
export function isAllowedWithinRoots(targetPath: string, roots: string[]): boolean {
  try {
    assertAllowedWithinRoots(targetPath, roots)
    return true
  } catch (error) {
    if (error instanceof PathGuardError) return false
    throw error
  }
}
