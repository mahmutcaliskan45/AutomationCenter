import { execFile } from 'child_process'
import { DEFAULT_LANGUAGE, languageSchema, type Language } from '../../shared/schemas/settings'

export type InstallerLanguage = Language

/** NSIS kurulum betiğinin (build/installer.nsh) yazdığı kayıt defteri konumu. */
export const INSTALLER_REG_KEY = 'HKCU\\Software\\AutomationCenter'
export const INSTALLER_REG_VALUE = 'InstallerLanguage'

/** NSIS `$LANGUAGE` LCID → uygulama dili eşlemesi. Listede olmayan değer → null. */
const INSTALLER_LANGUAGE_MAP: Record<string, InstallerLanguage> = {
  '1055': 'tr', // Turkish (Turkey)
  '1033': 'en', // English (United States)
  '2057': 'en' // English (United Kingdom)
}

export type RegValueReader = (
  key: string,
  valueName: string
) => string | null | Promise<string | null>

/**
 * `reg query <key> /v <valueName>` çıktısından değeri çıkarır.
 * Tipik satır: `    InstallerLanguage    REG_SZ    2057`
 * Değer bulunamazsa null döner.
 */
export function parseRegQueryOutput(stdout: string, valueName: string): string | null {
  const lines = stdout.split(/\r?\n/)
  for (const line of lines) {
    const match = /^\s+(\S+)\s+REG_\w+\s+(.*)$/.exec(line)
    if (!match) continue
    if (match[1].toLowerCase() !== valueName.toLowerCase()) continue
    const value = match[2].trim()
    return value.length > 0 ? value : null
  }
  return null
}

/** Registry'den okunan ham değeri (LCID) uygulama diline çevirir. */
export function mapInstallerLanguage(rawValue: string | null): InstallerLanguage | null {
  if (rawValue === null) return null
  return INSTALLER_LANGUAGE_MAP[rawValue.trim()] ?? null
}

/**
 * `reg query` ile kayıt defteri değerini okur. Kabuk kullanılmaz, pencere
 * gizlenir. Anahtar/değer yoksa, reg başarısız olursa ya da Windows dışı bir
 * ortamda çalışırsa hata fırlatmadan null döner.
 */
export function readRegValue(key: string, valueName: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      execFile(
        'reg',
        ['query', key, '/v', valueName],
        { windowsHide: true, shell: false },
        (error, stdout) => {
          if (error) {
            resolve(null)
            return
          }
          resolve(parseRegQueryOutput(String(stdout), valueName))
        }
      )
    } catch {
      resolve(null)
    }
  })
}

/**
 * Kurulum dilini registry'den okur: 1055 → 'tr', 1033/2057 → 'en';
 * diğer değer, eksik anahtar veya okuma hatası → null. Electron'a bağımlı
 * değildir; Vitest'te okuyucu enjekte edilebilir ya da `reg query` mock'lanır.
 */
export async function readInstallerLanguage(
  readValue: RegValueReader = readRegValue
): Promise<InstallerLanguage | null> {
  try {
    const raw = await readValue(INSTALLER_REG_KEY, INSTALLER_REG_VALUE)
    return mapInstallerLanguage(raw)
  } catch {
    return null
  }
}

export interface LanguageSettingsStore {
  get<T>(key: string): T | undefined
  set(key: string, value: unknown): void
}

export type LanguageSource = 'settings' | 'installer' | 'default'

export interface InitialLanguageResult {
  language: Language
  source: LanguageSource
}

/**
 * Açılışta dili belirler: önce DB'deki kayıtlı değer (settings), yoksa
 * kurulumun registry değeri (installer), o da yoksa varsayılan tr.
 * DB'de geçerli kayıt yoksa seçilen dil DB'ye yazılır.
 */
export async function resolveInitialLanguage(
  settings: LanguageSettingsStore,
  readInstaller: () => Promise<InstallerLanguage | null> = readInstallerLanguage
): Promise<InitialLanguageResult> {
  const stored = languageSchema.safeParse(settings.get('language'))
  if (stored.success) {
    return { language: stored.data, source: 'settings' }
  }

  const installerLanguage = await readInstaller()
  const language = installerLanguage ?? DEFAULT_LANGUAGE
  settings.set('language', language)
  return { language, source: installerLanguage ? 'installer' : 'default' }
}
