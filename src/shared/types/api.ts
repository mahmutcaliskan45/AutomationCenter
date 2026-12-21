import type {
  CopyOptions,
  DeepAnalysis,
  DeepAnalyzeOptionsInput,
  DryRunResult,
  DuplicateGroup,
  DuplicateOptionsInput,
  FileEntry,
  FileFilter,
  FileOperationReport,
  FolderAnalysis,
  MoveOptions,
  OperationOutcome,
  OverwritePolicy,
  PlannedOperation,
  RenamePattern,
  ScanOptions,
  SkipEntry
} from '../schemas/fileOperations'

export type {
  CopyOptions,
  DeepAnalysis,
  DeepAnalyzeOptionsInput,
  DryRunResult,
  DuplicateGroup,
  DuplicateOptionsInput,
  FileEntry,
  FileFilter,
  FileOperationReport,
  FolderAnalysis,
  MoveOptions,
  OperationOutcome,
  OverwritePolicy,
  PlannedOperation,
  RenamePattern,
  ScanOptions,
  SkipEntry
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string }

export interface FilesProgress {
  processed: number
  total: number
}

export interface AppApi {
  getVersion: () => Promise<string>
}

export type SettingsSetResult = { ok: true } | { ok: false; error: string }

export interface SettingsApi {
  get: <T = unknown>(key: string) => Promise<T | undefined>
  set: (key: string, value: unknown) => Promise<SettingsSetResult>
}

export interface SafeRoot {
  id: number
  path: string
  createdAt: number
}

export type SafeRootsListResult = SafeRoot[] | { ok: false; error: string }
export type SafeRootsMutationResult = { ok: true } | { ok: false; error: string }

export interface SafeRootsApi {
  list: () => Promise<SafeRootsListResult>
  add: (path: string) => Promise<SafeRootsMutationResult>
  remove: (id: number) => Promise<SafeRootsMutationResult>
}

export interface FilesApi {
  scan: (dir: string, options?: ScanOptions) => Promise<IpcResult<FileEntry[]>>
  previewMove: (
    sources: string[],
    targetDir: string,
    options: MoveOptions
  ) => Promise<IpcResult<DryRunResult>>
  move: (
    sources: string[],
    targetDir: string,
    options: MoveOptions
  ) => Promise<IpcResult<FileOperationReport>>
  previewCopy: (
    sources: string[],
    targetDir: string,
    options: CopyOptions
  ) => Promise<IpcResult<DryRunResult>>
  copy: (
    sources: string[],
    targetDir: string,
    options: CopyOptions
  ) => Promise<IpcResult<FileOperationReport>>
  previewRename: (sources: string[], pattern: RenamePattern) => Promise<IpcResult<DryRunResult>>
  rename: (sources: string[], pattern: RenamePattern) => Promise<IpcResult<FileOperationReport>>
  createFolder: (parentDir: string, name: string) => Promise<IpcResult<{ path: string }>>
  analyze: (dir: string) => Promise<IpcResult<FolderAnalysis>>
  findDuplicates: (
    rootDir: string,
    options: DuplicateOptionsInput
  ) => Promise<IpcResult<DuplicateGroup[]>>
  deepAnalyze: (
    rootDir: string,
    options: DeepAnalyzeOptionsInput
  ) => Promise<IpcResult<DeepAnalysis>>
  onDuplicatesProgress: (callback: (progress: FilesProgress) => void) => () => void
  onDeepAnalyzeProgress: (callback: (progress: FilesProgress) => void) => () => void
  pickFolder: () => Promise<IpcResult<string | null>>
  pickFiles: () => Promise<IpcResult<string[] | null>>
}

export interface AutomationCenterApi {
  app: AppApi
  settings: SettingsApi
  safeRoots: SafeRootsApi
  files: FilesApi
}
