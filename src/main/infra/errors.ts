export type PathGuardErrorCode = 'FORBIDDEN_PATH' | 'INVALID_PATH' | 'SYMLINK_ESCAPE'

/**
 * pathGuard tarafından fırlatılan güvenlik hatası.
 * `code` alanı, çağıran katmanın hatayı programatik olarak ayırt etmesini sağlar.
 */
export class PathGuardError extends Error {
  readonly code: PathGuardErrorCode
  readonly targetPath?: string

  constructor(code: PathGuardErrorCode, message: string, targetPath?: string) {
    super(message)
    this.name = 'PathGuardError'
    this.code = code
    this.targetPath = targetPath
  }
}
