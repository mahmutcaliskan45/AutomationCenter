import { randomUUID } from 'crypto'
import type { Stats } from 'fs'
import { cp, lstat, mkdir, readdir, rename, rm, utimes } from 'fs/promises'
import { basename, dirname, extname, join, parse, resolve, sep } from 'path'
import fg from 'fast-glob'
import type {
  CopyOptions,
  DryRunResult,
  ExtensionSummary,
  FileEntry,
  FileFilter,
  FileOperationReport,
  FolderAnalysis,
  MoveOptions,
  OperationOutcome,
  PlannedOperation,
  RenamePattern,
  ScanOptions,
  SkipEntry
} from '../../shared/schemas/fileOperations'
import { fileNameSchema, renamePatternSchema } from '../../shared/schemas/fileOperations'
import { logger } from '../infra/logger'
import * as pathGuard from '../infra/pathGuard'
import { buildUndoPayload, createUndoToken } from '../infra/undoManager'
import type { OperationsRepo } from '../repositories/operationsRepo'

const IS_WINDOWS = process.platform === 'win32'

export type ServiceResult<T> = { ok: true; results: T } | { ok: false; error: string }
export type CreateFolderResult = { ok: true; path: string } | { ok: false; error: string }

export interface FileServiceDeps {
  operationsRepo: OperationsRepo
  /** Test/entegrasyon için override edilebilir; varsayılan pathGuard.assertAllowed. */
  assertAllowed?: (targetPath: string) => void
  now?: () => number
}

export interface FileService {
  scanFolder: (dir: string, options?: ScanOptions) => Promise<FileEntry[]>
  previewMove: (sources: string[], targetDir: string, options: MoveOptions) => Promise<DryRunResult>
  move: (
    sources: string[],
    targetDir: string,
    options: MoveOptions
  ) => Promise<ServiceResult<FileOperationReport>>
  previewCopy: (sources: string[], targetDir: string, options: CopyOptions) => Promise<DryRunResult>
  copy: (
    sources: string[],
    targetDir: string,
    options: CopyOptions
  ) => Promise<ServiceResult<FileOperationReport>>
  previewRename: (sources: string[], pattern: RenamePattern) => Promise<DryRunResult>
  rename: (sources: string[], pattern: RenamePattern) => Promise<ServiceResult<FileOperationReport>>
  renameExact: (
    sources: string[],
    targetNames: string[]
  ) => Promise<ServiceResult<FileOperationReport>>
  createFolder: (parentDir: string, name: string) => Promise<CreateFolderResult>
  analyzeFolder: (dir: string) => Promise<FolderAnalysis>
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen hata'
}

function pathKey(targetPath: string): string {
  const resolved = resolve(targetPath)
  const root = parse(resolved).root
  let normalized = resolved
  while (normalized.length > root.length && normalized.endsWith(sep)) {
    normalized = normalized.slice(0, -1)
  }
  return IS_WINDOWS ? normalized.toLowerCase() : normalized
}

function isWithinDir(parent: string, child: string): boolean {
  const parentKey = pathKey(parent)
  const childKey = pathKey(child)
  if (childKey === parentKey) return true
  const prefix = parentKey.endsWith(sep) ? parentKey : `${parentKey}${sep}`
  return childKey.startsWith(prefix)
}

function normalizeExtension(value: string): string {
  return value.trim().replace(/^\.+/, '').toLowerCase()
}

function extensionOf(name: string): string {
  return normalizeExtension(extname(name))
}

async function entryInfo(targetPath: string): Promise<Stats | null> {
  try {
    return await lstat(targetPath)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') return null
    throw error
  }
}

async function pathExists(targetPath: string): Promise<boolean> {
  return (await entryInfo(targetPath)) !== null
}

function hasFileOnlyFilter(filter: FileFilter): boolean {
  return (
    Boolean(filter.extensions && filter.extensions.length > 0) ||
    filter.minSizeBytes !== undefined ||
    filter.maxSizeBytes !== undefined ||
    filter.modifiedAfter !== undefined ||
    filter.modifiedBefore !== undefined
  )
}

/**
 * Filtre semantiği:
 * - nameContains hem dosya hem klasör adına uygulanır (büyük/küçük harf duyarsız).
 * - Uzantı/boyut/tarih filtreleri yalnızca dosyalara uygulanır; bu filtrelerden
 *   biri verildiğinde klasörler sonuçtan çıkar.
 */
export function matchesFileFilter(entry: FileEntry, filter?: FileFilter): boolean {
  if (!filter) return true
  if (filter.nameContains !== undefined) {
    if (!entry.name.toLowerCase().includes(filter.nameContains.toLowerCase())) return false
  }
  if (entry.isDirectory) return !hasFileOnlyFilter(filter)
  if (filter.extensions && filter.extensions.length > 0) {
    const allowed = new Set(filter.extensions.map(normalizeExtension).filter(Boolean))
    if (!allowed.has(entry.ext)) return false
  }
  if (filter.minSizeBytes !== undefined && entry.size < filter.minSizeBytes) return false
  if (filter.maxSizeBytes !== undefined && entry.size > filter.maxSizeBytes) return false
  if (filter.modifiedAfter !== undefined && entry.modifiedAt < filter.modifiedAfter) return false
  if (filter.modifiedBefore !== undefined && entry.modifiedAt > filter.modifiedBefore) return false
  return true
}

function sortEntries(entries: FileEntry[]): FileEntry[] {
  return entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
    return a.name.localeCompare(b.name, 'tr')
  })
}

async function findAvailablePath(targetPath: string, reserved: Set<string>): Promise<string> {
  const dir = dirname(targetPath)
  const ext = extname(targetPath)
  const stem = basename(targetPath, ext)
  for (let i = 1; i <= 9999; i += 1) {
    const candidate = join(dir, `${stem} (${i})${ext}`)
    if (reserved.has(pathKey(candidate))) continue
    if (await pathExists(candidate)) continue
    return candidate
  }
  throw new Error(`Uygun boş hedef adı bulunamadı: ${targetPath}`)
}

interface AtomicMoveOptions {
  overwrite: boolean
  opId: string
}

/**
 * Atomik taşıma: aynı sürücüde önce geçici ada rename, sonra hedefe rename.
 * Farklı sürücüde (EXDEV) önce geçici kopya, sonra rename, en son kaynağı kaldır.
 */
async function moveEntryAtomic(
  from: string,
  to: string,
  options: AtomicMoveOptions
): Promise<void> {
  const targetDir = dirname(to)
  await mkdir(targetDir, { recursive: true })
  const tempPath = join(targetDir, `.${basename(to)}.${options.opId}.tmp`)
  await rm(tempPath, { recursive: true, force: true })

  const sameVolume =
    parse(resolve(from)).root.toLowerCase() === parse(resolve(to)).root.toLowerCase()

  if (sameVolume) {
    if (options.overwrite) {
      await rename(from, tempPath)
      try {
        await rename(tempPath, to)
      } catch (error) {
        await rename(tempPath, from).catch(() => undefined)
        throw error
      }
      return
    }
    if (await pathExists(to)) {
      throw new Error(`Hedef zaten var: ${to}`)
    }
    try {
      await rename(from, to)
      return
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error
    }
  }

  // Farklı sürücü veya EXDEV: geçici kopya → atomik rename → kaynağı kaldır.
  await cp(from, tempPath, {
    recursive: true,
    preserveTimestamps: true,
    errorOnExist: true,
    force: false
  })
  try {
    await rename(tempPath, to)
  } catch (error) {
    await rm(tempPath, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }
  try {
    await rm(from, { recursive: true, force: false })
  } catch (error) {
    await rm(to, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }
}

interface AtomicCopyOptions {
  overwrite: boolean
  preserveTimestamps: boolean
  opId: string
}

/** Atomik kopya: hedef klasörde geçici kopya → rename. */
async function copyEntryAtomic(
  from: string,
  to: string,
  options: AtomicCopyOptions
): Promise<void> {
  const targetDir = dirname(to)
  await mkdir(targetDir, { recursive: true })
  const tempPath = join(targetDir, `.${basename(to)}.${options.opId}.tmp`)
  await rm(tempPath, { recursive: true, force: true })

  if (!options.overwrite && (await pathExists(to))) {
    throw new Error(`Hedef zaten var: ${to}`)
  }

  await cp(from, tempPath, {
    recursive: true,
    preserveTimestamps: options.preserveTimestamps,
    errorOnExist: true,
    force: false
  })
  if (!options.preserveTimestamps) {
    // Windows'ta kopyalama dosya metaverisini (zaman damgası dahil) taşıyabilir;
    // istenmediğinde açıkça şimdiki zamanı yaz.
    const stamp = new Date()
    await utimes(tempPath, stamp, stamp).catch(() => undefined)
  }
  try {
    await rename(tempPath, to)
  } catch (error) {
    await rm(tempPath, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }
}

export function createFileService(deps: FileServiceDeps): FileService {
  const { operationsRepo } = deps
  const assertAllowed = deps.assertAllowed ?? pathGuard.assertAllowed
  const now = deps.now ?? Date.now

  function recordOperation(
    opType: 'move' | 'copy' | 'rename',
    sourcePath: string,
    targetPath: string,
    status: 'success' | 'failed',
    message?: string
  ): void {
    try {
      if (status === 'success') {
        operationsRepo.create({
          opType,
          sourcePath,
          targetPath,
          status,
          undoToken: createUndoToken(),
          undoPayloadJson: JSON.stringify(buildUndoPayload(opType, { sourcePath, targetPath })),
          message: message ?? null
        })
      } else {
        operationsRepo.create({
          opType,
          sourcePath,
          targetPath,
          status,
          message: message ?? null
        })
      }
    } catch (error) {
      logger.error(`[fileService] İşlem kaydı yazılamadı (${opType}):`, errorMessage(error))
    }
  }

  async function scanFolder(dir: string, options: ScanOptions = {}): Promise<FileEntry[]> {
    assertAllowed(dir)
    const root = resolve(dir)
    const rootInfo = await entryInfo(root)
    if (!rootInfo) throw new Error(`Klasör bulunamadı: ${root}`)
    if (rootInfo.isSymbolicLink()) throw new Error(`Sembolik bağlantı taranmaz: ${root}`)
    if (!rootInfo.isDirectory()) throw new Error(`Yol bir klasör değil: ${root}`)

    const recursive = options.recursive ?? false
    const rawPaths = await fg(recursive ? '**/*' : '*', {
      cwd: root,
      absolute: true,
      onlyFiles: false,
      dot: false,
      followSymbolicLinks: false,
      suppressErrors: false,
      unique: true
    })

    const entries: FileEntry[] = []
    for (const rawPath of rawPaths) {
      const fullPath = resolve(rawPath)
      // Savunma: cwd dışına çıkan sonuçları yok say.
      if (!isWithinDir(root, fullPath)) continue
      const info = await entryInfo(fullPath)
      if (!info) continue
      if (info.isSymbolicLink()) continue
      if (!info.isFile() && !info.isDirectory()) continue

      const isDirectory = info.isDirectory()
      const name = basename(fullPath)
      const entry: FileEntry = {
        path: fullPath,
        name,
        ext: isDirectory ? '' : extensionOf(name),
        size: isDirectory ? 0 : info.size,
        modifiedAt: info.mtimeMs,
        isDirectory
      }
      if (matchesFileFilter(entry, options.filter)) entries.push(entry)
    }

    return sortEntries(entries)
  }

  async function buildPreview(
    opType: 'move' | 'copy',
    sources: string[],
    targetDir: string,
    options: MoveOptions
  ): Promise<DryRunResult> {
    assertAllowed(targetDir)
    if (!Array.isArray(sources) || sources.length === 0) {
      throw new Error('En az bir kaynak gerekli')
    }

    const target = resolve(targetDir)
    const planned: PlannedOperation[] = []
    const skipped: SkipEntry[] = []
    const warnings: string[] = []
    const reserved = new Set<string>()

    const targetInfo = await entryInfo(target)
    const targetIsDir =
      targetInfo !== null && targetInfo.isDirectory() && !targetInfo.isSymbolicLink()
    if (!targetIsDir) {
      if (targetInfo !== null) {
        warnings.push(`Hedef bir klasör değil: ${target}`)
        for (const source of sources) {
          skipped.push({ sourcePath: source, reason: 'Hedef bir klasör değil' })
        }
        return { planned, skipped, warnings }
      }
      if (options.createTargetIfMissing) {
        warnings.push(`Hedef klasör yok; işlem sırasında oluşturulacak: ${target}`)
      } else {
        warnings.push(`Hedef klasör bulunamadı: ${target}`)
        for (const source of sources) {
          skipped.push({ sourcePath: source, reason: 'Hedef klasör yok' })
        }
        return { planned, skipped, warnings }
      }
    }

    const seenSources = new Set<string>()
    for (const rawSource of sources) {
      assertAllowed(rawSource)
      const source = resolve(rawSource)
      const sourceKey = pathKey(source)

      if (seenSources.has(sourceKey)) {
        skipped.push({ sourcePath: source, reason: 'Aynı kaynak birden fazla kez verildi' })
        continue
      }
      seenSources.add(sourceKey)

      const sourceInfo = await entryInfo(source)
      if (!sourceInfo) {
        skipped.push({ sourcePath: source, reason: 'Kaynak bulunamadı' })
        warnings.push(`Kaynak bulunamadı: ${source}`)
        continue
      }
      if (sourceInfo.isSymbolicLink()) {
        skipped.push({ sourcePath: source, reason: 'Sembolik bağlantı desteklenmiyor' })
        warnings.push(`Sembolik bağlantı atlandı: ${source}`)
        continue
      }
      if (!sourceInfo.isFile() && !sourceInfo.isDirectory()) {
        skipped.push({ sourcePath: source, reason: 'Desteklenmeyen öğe türü' })
        continue
      }

      const sourceIsDir = sourceInfo.isDirectory()
      let targetPath = join(target, basename(source))

      if (pathKey(source) === pathKey(targetPath)) {
        skipped.push({ sourcePath: source, targetPath, reason: 'Kaynak zaten hedef klasörde' })
        continue
      }
      if (sourceIsDir && isWithinDir(source, target)) {
        skipped.push({
          sourcePath: source,
          targetPath,
          reason: 'Klasör kendi alt klasörüne taşınamaz/kopyalanamaz'
        })
        warnings.push(`Klasör kendi alt klasörüne işlenemez: ${source}`)
        continue
      }

      const targetKey = pathKey(targetPath)
      const batchConflict = reserved.has(targetKey)
      const diskConflictInfo = batchConflict ? null : await entryInfo(targetPath)
      const hasConflict = batchConflict || diskConflictInfo !== null

      if (hasConflict) {
        if (options.overwrite === 'rename') {
          try {
            targetPath = await findAvailablePath(targetPath, reserved)
          } catch (error) {
            const message = errorMessage(error)
            skipped.push({ sourcePath: source, targetPath, reason: message })
            warnings.push(message)
            continue
          }
          planned.push({
            opType,
            sourcePath: source,
            targetPath,
            reason: 'Çakışma nedeniyle yeni ad verildi'
          })
          reserved.add(pathKey(targetPath))
          continue
        }

        if (options.overwrite === 'overwrite') {
          if (diskConflictInfo !== null && diskConflictInfo.isDirectory() !== sourceIsDir) {
            skipped.push({
              sourcePath: source,
              targetPath,
              reason: 'Hedef türü uyuşmuyor (dosya/klasör)'
            })
            warnings.push(`Tür uyuşmazlığı: ${targetPath}`)
            continue
          }
          if (sourceIsDir) {
            skipped.push({
              sourcePath: source,
              targetPath,
              reason: 'Klasör üzerine yazma desteklenmiyor'
            })
            warnings.push(`Klasör üzerine yazma desteklenmiyor: ${targetPath}`)
            continue
          }
          planned.push({
            opType,
            sourcePath: source,
            targetPath,
            reason: 'Hedefin üzerine yazılacak'
          })
          reserved.add(targetKey)
          continue
        }

        skipped.push({
          sourcePath: source,
          targetPath,
          reason: options.overwrite === 'ask' ? 'Çakışma: politika seçilmedi' : 'Hedef zaten var'
        })
        continue
      }

      planned.push({ opType, sourcePath: source, targetPath })
      reserved.add(targetKey)
    }

    if (skipped.length > 0) warnings.push(`${skipped.length} öğe atlanacak`)
    return { planned, skipped, warnings }
  }

  async function executeTransfer(
    opType: 'move' | 'copy',
    sources: string[],
    targetDir: string,
    options: MoveOptions & { preserveTimestamps?: boolean }
  ): Promise<ServiceResult<FileOperationReport>> {
    const started = now()
    try {
      assertAllowed(targetDir)
      const target = resolve(targetDir)
      const preview = await buildPreview(opType, sources, targetDir, options)

      if (
        preview.planned.length > 0 &&
        !(await pathExists(target)) &&
        options.createTargetIfMissing
      ) {
        await mkdir(target, { recursive: true })
      }

      const allowOverwrite = options.overwrite === 'overwrite'
      const preserveTimestamps = opType === 'move' ? true : (options.preserveTimestamps ?? true)

      const operations: OperationOutcome[] = []
      let succeeded = 0
      let failed = 0

      for (const skip of preview.skipped) {
        operations.push({
          opType,
          sourcePath: skip.sourcePath,
          targetPath: skip.targetPath ?? '',
          status: 'skipped',
          message: skip.reason
        })
      }

      for (const plan of preview.planned) {
        try {
          const sourceInfo = await entryInfo(plan.sourcePath)
          if (!sourceInfo) throw new Error(`Kaynak bulunamadı: ${plan.sourcePath}`)
          if (sourceInfo.isSymbolicLink()) {
            throw new Error(`Sembolik bağlantı desteklenmiyor: ${plan.sourcePath}`)
          }
          const targetInfo = await entryInfo(plan.targetPath)
          if (targetInfo !== null) {
            if (targetInfo.isDirectory()) {
              throw new Error(`Hedef klasör zaten var: ${plan.targetPath}`)
            }
            if (!allowOverwrite) throw new Error(`Hedef zaten var: ${plan.targetPath}`)
            if (sourceInfo.isDirectory()) {
              throw new Error(`Klasör üzerine yazma desteklenmiyor: ${plan.targetPath}`)
            }
          }

          const opId = randomUUID()
          if (opType === 'move') {
            await moveEntryAtomic(plan.sourcePath, plan.targetPath, {
              overwrite: allowOverwrite,
              opId
            })
          } else {
            await copyEntryAtomic(plan.sourcePath, plan.targetPath, {
              overwrite: allowOverwrite,
              preserveTimestamps,
              opId
            })
          }

          succeeded += 1
          operations.push({
            opType,
            sourcePath: plan.sourcePath,
            targetPath: plan.targetPath,
            status: 'success',
            message: plan.reason
          })
          recordOperation(opType, plan.sourcePath, plan.targetPath, 'success', plan.reason)
        } catch (error) {
          failed += 1
          const message = errorMessage(error)
          operations.push({
            opType,
            sourcePath: plan.sourcePath,
            targetPath: plan.targetPath,
            status: 'failed',
            message
          })
          recordOperation(opType, plan.sourcePath, plan.targetPath, 'failed', message)
          logger.warn(
            `[fileService] ${opType} başarısız: ${plan.sourcePath} → ${plan.targetPath}: ${message}`
          )
        }
      }

      return {
        ok: true,
        results: {
          total: sources.length,
          succeeded,
          failed,
          skipped: preview.skipped.length,
          durationMs: Math.max(0, now() - started),
          operations
        }
      }
    } catch (error) {
      const message = errorMessage(error)
      logger.warn(`[fileService] ${opType} başlatılamadı: ${message}`)
      return { ok: false, error: message }
    }
  }

  async function previewMove(
    sources: string[],
    targetDir: string,
    options: MoveOptions
  ): Promise<DryRunResult> {
    return buildPreview('move', sources, targetDir, options)
  }

  async function move(
    sources: string[],
    targetDir: string,
    options: MoveOptions
  ): Promise<ServiceResult<FileOperationReport>> {
    return executeTransfer('move', sources, targetDir, options)
  }

  async function previewCopy(
    sources: string[],
    targetDir: string,
    options: CopyOptions
  ): Promise<DryRunResult> {
    return buildPreview('copy', sources, targetDir, options)
  }

  async function copy(
    sources: string[],
    targetDir: string,
    options: CopyOptions
  ): Promise<ServiceResult<FileOperationReport>> {
    return executeTransfer('copy', sources, targetDir, options)
  }

  async function previewRename(sources: string[], pattern: RenamePattern): Promise<DryRunResult> {
    if (!Array.isArray(sources) || sources.length === 0) {
      throw new Error('En az bir kaynak gerekli')
    }
    const parsedPattern = renamePatternSchema.safeParse(pattern)
    if (!parsedPattern.success) {
      const detail = parsedPattern.error.issues.map((issue) => issue.message).join('; ')
      throw new Error(`Geçersiz desen: ${detail}`)
    }
    const template = parsedPattern.data.pattern
    const counterStart = parsedPattern.data.counterStart ?? 1
    const counterPadding = parsedPattern.data.counterPadding ?? 3

    const planned: PlannedOperation[] = []
    const usedSources = new Set<string>()
    const usedTargets = new Set<string>()

    for (let i = 0; i < sources.length; i += 1) {
      const rawSource = sources[i]
      assertAllowed(rawSource)
      const source = resolve(rawSource)
      const sourceKey = pathKey(source)
      if (usedSources.has(sourceKey)) {
        throw new Error(`Aynı kaynak birden fazla kez verildi: ${source}`)
      }
      usedSources.add(sourceKey)

      const info = await entryInfo(source)
      if (!info) throw new Error(`Kaynak bulunamadı: ${source}`)
      if (info.isSymbolicLink()) {
        throw new Error(`Sembolik bağlantı yeniden adlandırılmaz: ${source}`)
      }
      if (!info.isFile() && !info.isDirectory()) {
        throw new Error(`Desteklenmeyen öğe türü: ${source}`)
      }

      const counter = String(counterStart + i).padStart(counterPadding, '0')
      const newStem = template.split('{n}').join(counter)
      const ext = info.isDirectory() ? '' : extname(basename(source))
      const newName = `${newStem}${ext}`

      const nameCheck = fileNameSchema.safeParse(newName)
      if (!nameCheck.success) {
        throw new Error(`Geçersiz hedef ad: ${newName}`)
      }

      const targetPath = join(dirname(source), newName)
      assertAllowed(targetPath)
      const targetKey = pathKey(targetPath)

      if (targetKey === sourceKey) {
        throw new Error(`Yeni ad kaynakla aynı: ${targetPath}`)
      }
      if (usedTargets.has(targetKey)) {
        throw new Error(`Çakışma: birden fazla kaynak aynı hedef adı üretiyor: ${newName}`)
      }
      usedTargets.add(targetKey)
      if (await pathExists(targetPath)) {
        throw new Error(`Çakışma: hedef zaten mevcut: ${targetPath}`)
      }

      planned.push({ opType: 'rename', sourcePath: source, targetPath })
    }

    return { planned, skipped: [], warnings: [] }
  }

  async function rename(
    sources: string[],
    pattern: RenamePattern
  ): Promise<ServiceResult<FileOperationReport>> {
    const started = now()
    try {
      const preview = await previewRename(sources, pattern)
      const operations: OperationOutcome[] = []
      let succeeded = 0
      let failed = 0

      for (const plan of preview.planned) {
        try {
          const sourceInfo = await entryInfo(plan.sourcePath)
          if (!sourceInfo) throw new Error(`Kaynak bulunamadı: ${plan.sourcePath}`)
          if (await pathExists(plan.targetPath)) {
            throw new Error(`Çakışma: hedef zaten mevcut: ${plan.targetPath}`)
          }
          await moveEntryAtomic(plan.sourcePath, plan.targetPath, {
            overwrite: false,
            opId: randomUUID()
          })
          succeeded += 1
          operations.push({
            opType: 'rename',
            sourcePath: plan.sourcePath,
            targetPath: plan.targetPath,
            status: 'success'
          })
          recordOperation('rename', plan.sourcePath, plan.targetPath, 'success')
        } catch (error) {
          failed += 1
          const message = errorMessage(error)
          operations.push({
            opType: 'rename',
            sourcePath: plan.sourcePath,
            targetPath: plan.targetPath,
            status: 'failed',
            message
          })
          recordOperation('rename', plan.sourcePath, plan.targetPath, 'failed', message)
          logger.warn(
            `[fileService] rename başarısız: ${plan.sourcePath} → ${plan.targetPath}: ${message}`
          )
        }
      }

      return {
        ok: true,
        results: {
          total: sources.length,
          succeeded,
          failed,
          skipped: 0,
          durationMs: Math.max(0, now() - started),
          operations
        }
      }
    } catch (error) {
      const message = errorMessage(error)
      logger.warn(`[fileService] rename başlatılamadı: ${message}`)
      return { ok: false, error: message }
    }
  }

  async function renameExact(
    sources: string[],
    targetNames: string[]
  ): Promise<ServiceResult<FileOperationReport>> {
    const started = now()
    try {
      if (sources.length === 0 || sources.length !== targetNames.length) {
        throw new Error('Kaynak ve hedef ad listeleri aynı sayıda ve boş olmayan değerler olmalı')
      }
      const plans: PlannedOperation[] = []
      for (let index = 0; index < sources.length; index += 1) {
        const source = resolve(sources[index])
        assertAllowed(source)
        const name = fileNameSchema.parse(targetNames[index])
        const sourceInfo = await entryInfo(source)
        if (
          !sourceInfo ||
          sourceInfo.isSymbolicLink() ||
          (!sourceInfo.isFile() && !sourceInfo.isDirectory())
        ) {
          throw new Error(`Kaynak bulunamadı veya desteklenmiyor: ${source}`)
        }
        const targetPath = join(dirname(source), name)
        assertAllowed(targetPath)
        if (pathKey(source) === pathKey(targetPath))
          throw new Error(`Yeni ad kaynakla aynı: ${targetPath}`)
        if (await pathExists(targetPath))
          throw new Error(`Çakışma: hedef zaten mevcut: ${targetPath}`)
        plans.push({ opType: 'rename', sourcePath: source, targetPath })
      }
      const operations: OperationOutcome[] = []
      let succeeded = 0
      let failed = 0
      for (const plan of plans) {
        try {
          await moveEntryAtomic(plan.sourcePath, plan.targetPath, {
            overwrite: false,
            opId: randomUUID()
          })
          succeeded += 1
          operations.push({
            opType: 'rename',
            sourcePath: plan.sourcePath,
            targetPath: plan.targetPath,
            status: 'success'
          })
          recordOperation('rename', plan.sourcePath, plan.targetPath, 'success')
        } catch (error) {
          failed += 1
          const message = errorMessage(error)
          operations.push({
            opType: 'rename',
            sourcePath: plan.sourcePath,
            targetPath: plan.targetPath,
            status: 'failed',
            message
          })
          recordOperation('rename', plan.sourcePath, plan.targetPath, 'failed', message)
        }
      }
      return {
        ok: true,
        results: {
          total: sources.length,
          succeeded,
          failed,
          skipped: 0,
          durationMs: Math.max(0, now() - started),
          operations
        }
      }
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
  }

  async function createFolder(parentDir: string, name: string): Promise<CreateFolderResult> {
    try {
      assertAllowed(parentDir)
      const parent = resolve(parentDir)
      const nameCheck = fileNameSchema.safeParse(name)
      if (!nameCheck.success) {
        const detail = nameCheck.error.issues.map((issue) => issue.message).join('; ')
        return { ok: false, error: `Geçersiz klasör adı: ${detail}` }
      }

      const targetPath = join(parent, nameCheck.data)
      assertAllowed(targetPath)

      const parentInfo = await entryInfo(parent)
      if (!parentInfo || !parentInfo.isDirectory()) {
        return { ok: false, error: `Üst klasör bulunamadı: ${parent}` }
      }
      if (await pathExists(targetPath)) {
        return { ok: false, error: `Klasör zaten var: ${targetPath}` }
      }

      await mkdir(targetPath)
      try {
        operationsRepo.create({
          opType: 'createFolder',
          sourcePath: parent,
          targetPath,
          status: 'success'
        })
      } catch (error) {
        logger.error('[fileService] Klasör oluşturma kaydı yazılamadı:', errorMessage(error))
      }
      return { ok: true, path: targetPath }
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
  }

  async function analyzeFolder(dir: string): Promise<FolderAnalysis> {
    assertAllowed(dir)
    const root = resolve(dir)
    const rootInfo = await entryInfo(root)
    if (!rootInfo) throw new Error(`Klasör bulunamadı: ${root}`)
    if (rootInfo.isSymbolicLink()) throw new Error(`Sembolik bağlantı analiz edilmez: ${root}`)
    if (!rootInfo.isDirectory()) throw new Error(`Yol bir klasör değil: ${root}`)

    let totalSize = 0
    let fileCount = 0
    let dirCount = 0
    const byExtension: Record<string, ExtensionSummary> = {}

    const walk = async (current: string): Promise<void> => {
      const names = await readdir(current)
      for (const name of names) {
        const fullPath = join(current, name)
        const info = await entryInfo(fullPath)
        if (!info) continue
        // Bağlantıları izin kontrolünden önce ele: dışarıyı gösteren junction hata fırlatmasın, atlansın.
        if (info.isSymbolicLink()) continue
        assertAllowed(fullPath)

        if (info.isDirectory()) {
          dirCount += 1
          await walk(fullPath)
          continue
        }
        if (!info.isFile()) continue

        fileCount += 1
        totalSize += info.size
        const ext = extensionOf(name)
        const summary = byExtension[ext] ?? { count: 0, size: 0 }
        summary.count += 1
        summary.size += info.size
        byExtension[ext] = summary
      }
    }

    await walk(root)
    return { totalSize, fileCount, dirCount, byExtension }
  }

  return {
    scanFolder,
    previewMove,
    move,
    previewCopy,
    copy,
    previewRename,
    rename,
    renameExact,
    createFolder,
    analyzeFolder
  }
}
