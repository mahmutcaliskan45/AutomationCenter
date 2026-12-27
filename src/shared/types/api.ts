import type { Language } from '../schemas/settings'
import type {
  ProfileAction,
  ProfileCheckResult,
  ProfileLaunchRecord,
  ProfileRunOptions,
  ProfileRunResult,
  WorkProfile,
  WorkProfileInput
} from '../schemas/workProfiles'
import type {
  AutomationDefinition,
  AutomationDryRunResult,
  AutomationRunEvent,
  RunResult
} from '../schemas/automation'
import type {
  CompressRequest,
  CreateDocxRequest,
  ExtractDocxTextRequest,
  ExtractPagesRequest,
  ExtractTextRequest,
  ImagesToPdfRequest,
  MergeRequest,
  PdfInspection,
  PdfOperationResult,
  ReorderPagesRequest,
  RotatePagesRequest,
  SplitRequest
} from '../schemas/pdf'
import type {
  HistoryOperationFilters,
  HistoryOperationRow,
  HistoryRunFilters,
  HistoryRunRow,
  HistoryStepRow,
  HistoryTrashItem
} from '../schemas/history'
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

export type { Language }

export type {
  ProfileAction,
  ProfileCheckResult,
  ProfileLaunchRecord,
  ProfileRunOptions,
  ProfileRunResult,
  WorkProfile,
  WorkProfileInput,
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

export type {
  CompressRequest,
  CreateDocxRequest,
  ExtractDocxTextRequest,
  ExtractPagesRequest,
  ExtractTextRequest,
  ImagesToPdfRequest,
  MergeRequest,
  PdfInspection,
  PdfOperationResult,
  ReorderPagesRequest,
  RotatePagesRequest,
  SplitRequest
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string }

export interface FilesProgress {
  processed: number
  total: number
}

export interface AppApi {
  getVersion: () => Promise<string>
  getInitialLanguage: () => Language
}

export type SettingsSetResult = { ok: true } | { ok: false; error: string }

export interface SettingsApi {
  get: <T = unknown>(key: string) => Promise<T | undefined>
  set: (key: string, value: unknown) => Promise<SettingsSetResult>
  onLanguageChanged: (callback: (language: Language) => void) => () => void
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

export interface ProfilesApi {
  list: () => Promise<IpcResult<WorkProfile[]>>
  get: (id: string) => Promise<IpcResult<WorkProfile | null>>
  create: (profile: WorkProfileInput) => Promise<IpcResult<WorkProfile>>
  update: (id: string, profile: WorkProfileInput) => Promise<IpcResult<WorkProfile>>
  delete: (id: string) => Promise<IpcResult<{ deleted: boolean }>>
  check: (profile: WorkProfile) => Promise<IpcResult<ProfileCheckResult>>
  run: (profile: WorkProfile, options?: ProfileRunOptions) => Promise<IpcResult<ProfileRunResult>>
  pickApp: () => Promise<IpcResult<string | null>>
}

export interface PdfApi {
  merge: (request: MergeRequest) => Promise<IpcResult<PdfOperationResult>>
  split: (request: SplitRequest) => Promise<IpcResult<PdfOperationResult>>
  extractPages: (request: ExtractPagesRequest) => Promise<IpcResult<PdfOperationResult>>
  reorderPages: (request: ReorderPagesRequest) => Promise<IpcResult<PdfOperationResult>>
  rotatePages: (request: RotatePagesRequest) => Promise<IpcResult<PdfOperationResult>>
  compress: (request: CompressRequest) => Promise<IpcResult<PdfOperationResult>>
  imagesToPdf: (request: ImagesToPdfRequest) => Promise<IpcResult<PdfOperationResult>>
  extractText: (request: ExtractTextRequest) => Promise<IpcResult<PdfOperationResult>>
  createDocx: (request: CreateDocxRequest) => Promise<IpcResult<PdfOperationResult>>
  extractDocxText: (request: ExtractDocxTextRequest) => Promise<IpcResult<PdfOperationResult>>
  inspect: (input: string) => Promise<IpcResult<PdfInspection>>
  pickPdfFiles: () => Promise<IpcResult<string[] | null>>
  pickImages: () => Promise<IpcResult<string[] | null>>
  pickOutputPath: (defaultName?: string) => Promise<IpcResult<string | null>>
}

export interface AutomationsApi {
  list: () => Promise<IpcResult<AutomationDefinition[]>>
  get: (id: string) => Promise<IpcResult<AutomationDefinition | null>>
  create: (definition: AutomationDefinition) => Promise<IpcResult<AutomationDefinition>>
  update: (id: string, definition: AutomationDefinition) => Promise<IpcResult<AutomationDefinition>>
  delete: (id: string) => Promise<IpcResult<{ deleted: boolean }>>
  preview: (
    definition: AutomationDefinition | string,
    variables?: Record<string, string>
  ) => Promise<IpcResult<AutomationDryRunResult>>
  run: (
    definition: AutomationDefinition | string,
    variables?: Record<string, string>
  ) => Promise<IpcResult<RunResult>>
  cancel: (runId: string) => Promise<IpcResult<{ cancelled: boolean }>>
  answerAsk: (requestId: string, confirmed: boolean) => Promise<IpcResult<{ answered: boolean }>>
  onRunEvent: (callback: (event: AutomationRunEvent) => void) => () => void
}

export interface HistoryRunDetail {
  run: HistoryRunRow
  steps: HistoryStepRow[]
  operations: HistoryOperationRow[]
}

export interface UndoOperationResult {
  operationId: string
  status: 'undone' | 'failed'
  error?: string
}

export interface HistoryApi {
  listRuns: (
    filters?: HistoryRunFilters
  ) => Promise<IpcResult<{ runs: HistoryRunRow[]; total: number }>>
  getRun: (runId: string) => Promise<IpcResult<HistoryRunDetail | null>>
  rerun: (
    runId: string,
    overrideVariables?: Record<string, string>
  ) => Promise<IpcResult<RunResult>>
  undoOperation: (operationId: string) => Promise<IpcResult<HistoryOperationRow>>
  undoRun: (runId: string) => Promise<IpcResult<UndoOperationResult[]>>
  listOperations: (
    filters?: HistoryOperationFilters
  ) => Promise<IpcResult<{ operations: HistoryOperationRow[]; total: number }>>
}

export interface TrashApi {
  list: () => Promise<IpcResult<HistoryTrashItem[]>>
  restore: (fileName: string) => Promise<IpcResult<{ restoredPath: string }>>
  purge: (fileName: string) => Promise<IpcResult<{ purged: true }>>
  purgeExpired: (olderThanDays?: number) => Promise<IpcResult<{ removed: number }>>
}

export interface DashboardStats {
  /** Şablonlar hariç kullanıcı otomasyonu sayısı. */
  automationCount: number
  profileCount: number
  runsLast7Days: number
  runsLast30Days: number
  /** Son 30 gündeki success / toplam oranı (0..1); hiç çalıştırma yoksa null. */
  successRate30Days: number | null
  trashCount: number
  trashSizeBytes: number
  undoAvailableCount: number
}

export interface TopAutomation {
  automationId: string
  /** En son çalıştırmanın automation_name snapshot'ı. */
  name: string
  runCount: number
  lastRunAt: number
  lastStatus: string
}

export interface FrequentProfile {
  profileId: string
  /** En son başlatmanın profile_name snapshot'ı. */
  name: string
  launchCount: number
  lastLaunchAt: number
}

export interface RecentRun {
  id: string
  automationId: string | null
  automationName: string
  status: string
  startedAt: number
  finishedAt: number | null
  durationMs: number | null
  stepCount: number
}

export interface TrashSummary {
  count: number
  sizeBytes: number
  oldestAt?: number
}

export interface DashboardOverview {
  stats: DashboardStats
  topAutomations: TopAutomation[]
  frequentProfiles: FrequentProfile[]
  recentRuns: RecentRun[]
  trashSummary: TrashSummary
  /** Snapshot'ın üretildiği an (epoch ms). */
  generatedAt: number
}

export interface DashboardApi {
  getOverview: () => Promise<IpcResult<DashboardOverview>>
}

export interface AutomationCenterApi {
  app: AppApi
  settings: SettingsApi
  safeRoots: SafeRootsApi
  files: FilesApi
  profiles: ProfilesApi
  pdf: PdfApi
  automations: AutomationsApi
  history: HistoryApi
  trash: TrashApi
  dashboard: DashboardApi
}
