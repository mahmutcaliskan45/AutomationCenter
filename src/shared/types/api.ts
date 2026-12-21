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

export interface AutomationCenterApi {
  app: AppApi
  settings: SettingsApi
  safeRoots: SafeRootsApi
}
