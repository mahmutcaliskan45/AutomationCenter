import { useEffect, useState } from 'react'
import { Check, Languages, LoaderCircle, Moon, Save } from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import { Select } from '@renderer/components/ui/select'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppStore } from '@renderer/stores/app-store'
import { t as translate, type I18nKey } from '../../../../shared/i18n'
import type { Language } from '../../../../shared/schemas/settings'

const LOG_LEVELS = [
  { value: 'error', labelKey: 'settings.log.levels.error' },
  { value: 'warn', labelKey: 'settings.log.levels.warn' },
  { value: 'info', labelKey: 'settings.log.levels.info' },
  { value: 'debug', labelKey: 'settings.log.levels.debug' }
] as const satisfies readonly { value: string; labelKey: I18nKey }[]

type LogLevelValue = (typeof LOG_LEVELS)[number]['value']

function isLogLevel(value: unknown): value is LogLevelValue {
  return typeof value === 'string' && LOG_LEVELS.some((level) => level.value === value)
}

function isLanguage(value: unknown): value is Language {
  return value === 'tr' || value === 'en'
}

// Not: B aşamasında state tabanlı yapıya çevrilecek; A kapsamında dokunulmadı.
function isSavedMessage(message: string): boolean {
  return message.startsWith('Ayar kaydedildi')
}

export function SettingsPage(): React.JSX.Element {
  const { t, language } = useTranslation()
  const setLanguage = useAppStore((state) => state.setLanguage)

  const [retentionDays, setRetentionDays] = useState(14)
  const [logLevel, setLogLevel] = useState<LogLevelValue>('info')
  const [pendingLanguage, setPendingLanguage] = useState<Language>(language)
  const [loading, setLoading] = useState(true)
  const [savingLanguage, setSavingLanguage] = useState(false)
  const [savingTrash, setSavingTrash] = useState(false)
  const [savingLog, setSavingLog] = useState(false)
  const [languageMessage, setLanguageMessage] = useState('')
  const [trashMessage, setTrashMessage] = useState('')
  const [logMessage, setLogMessage] = useState('')

  useEffect(() => {
    let mounted = true
    void Promise.all([
      window.api.settings.get<number>('trashRetentionDays'),
      window.api.settings.get<string>('logLevel'),
      window.api.settings.get<string>('language')
    ]).then(([retention, level, storedLanguage]) => {
      if (!mounted) return
      if (
        typeof retention === 'number' &&
        Number.isInteger(retention) &&
        retention >= 1 &&
        retention <= 365
      ) {
        setRetentionDays(retention)
      }
      if (isLogLevel(level)) setLogLevel(level)
      if (isLanguage(storedLanguage)) setPendingLanguage(storedLanguage)
      setLoading(false)
    })
    return () => {
      mounted = false
    }
  }, [])

  async function saveLanguage(): Promise<void> {
    setSavingLanguage(true)
    setLanguageMessage('')
    const next = pendingLanguage
    const result = await window.api.settings.set('language', next)
    setSavingLanguage(false)
    if (result.ok) {
      setLanguage(next)
      // Başarı mesajı yeni dilde gösterilir; mevcut isSavedMessage mantığı değiştirilmedi.
      setLanguageMessage(translate('common.saved', undefined, next))
    } else {
      setLanguageMessage(result.error)
    }
  }

  async function saveTrash(): Promise<void> {
    setSavingTrash(true)
    setTrashMessage('')
    const result = await window.api.settings.set('trashRetentionDays', retentionDays)
    setSavingTrash(false)
    setTrashMessage(result.ok ? t('common.saved') : result.error)
  }

  async function saveLogLevel(): Promise<void> {
    setSavingLog(true)
    setLogMessage('')
    const result = await window.api.settings.set('logLevel', logLevel)
    setSavingLog(false)
    setLogMessage(result.ok ? t('settings.log.saved') : result.error)
  }

  return (
    <div className="space-y-6" data-testid="settings-page">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('settings.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('settings.subtitle')}</p>
      </div>

      <Card className="max-w-2xl" data-testid="settings-language-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Languages className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            {t('settings.language.title')}
          </CardTitle>
          <CardDescription>{t('settings.language.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="block max-w-xs space-y-2 text-sm font-medium" htmlFor="language">
            {t('settings.language.label')}
            <Select
              id="language"
              data-testid="language-select"
              value={pendingLanguage}
              disabled={loading || savingLanguage}
              onChange={(event) => {
                const next = event.target.value
                if (isLanguage(next)) setPendingLanguage(next)
              }}
            >
              <option value="tr">Türkçe</option>
              <option value="en">English</option>
            </Select>
          </label>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={() => void saveLanguage()}
              disabled={loading || savingLanguage}
              data-testid="save-language"
            >
              {savingLanguage ? <LoaderCircle className="animate-spin" /> : <Save />}
              {t('common.save')}
            </Button>
            {languageMessage && (
              <span
                className="flex items-center gap-1 text-sm text-muted-foreground"
                role="status"
                data-testid="language-settings-message"
              >
                {isSavedMessage(languageMessage) && <Check className="h-4 w-4" />}
                {languageMessage}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t('settings.language.hint')}</p>
        </CardContent>
      </Card>

      <Card className="max-w-2xl" data-testid="settings-theme-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Moon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            {t('settings.theme.title')}
          </CardTitle>
          <CardDescription>{t('settings.theme.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex max-w-xs items-center justify-between gap-4 rounded-md border border-border bg-muted/30 px-3 py-2">
            <span className="text-sm text-muted-foreground">{t('settings.theme.label')}</span>
            <span className="text-sm font-medium" data-testid="theme-value" aria-readonly="true">
              {t('settings.theme.value')}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{t('settings.theme.hint')}</p>
        </CardContent>
      </Card>

      <Card className="max-w-2xl" data-testid="settings-trash-card">
        <CardHeader>
          <CardTitle>{t('settings.trash.title')}</CardTitle>
          <CardDescription>{t('settings.trash.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="block max-w-xs space-y-2 text-sm font-medium" htmlFor="trash-retention">
            {t('settings.trash.retentionLabel')}
            <input
              id="trash-retention"
              data-testid="trash-retention-input"
              type="number"
              min={1}
              max={365}
              step={1}
              value={retentionDays}
              disabled={loading || savingTrash}
              onChange={(event) => {
                const next = Number(event.target.value)
                if (Number.isInteger(next) && next >= 1 && next <= 365) setRetentionDays(next)
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            />
          </label>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={() => void saveTrash()}
              disabled={loading || savingTrash}
              data-testid="save-trash-retention"
            >
              {savingTrash ? <LoaderCircle className="animate-spin" /> : <Save />}
              {t('common.save')}
            </Button>
            {trashMessage && (
              <span
                className="flex items-center gap-1 text-sm text-muted-foreground"
                role="status"
                data-testid="trash-settings-message"
              >
                {isSavedMessage(trashMessage) && <Check className="h-4 w-4" />}
                {trashMessage}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t('settings.trash.hint')}</p>
        </CardContent>
      </Card>

      <Card className="max-w-2xl" data-testid="settings-log-card">
        <CardHeader>
          <CardTitle>{t('settings.log.title')}</CardTitle>
          <CardDescription>{t('settings.log.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="block max-w-xs space-y-2 text-sm font-medium" htmlFor="log-level">
            {t('settings.log.levelLabel')}
            <Select
              id="log-level"
              data-testid="log-level-select"
              value={logLevel}
              disabled={loading || savingLog}
              onChange={(event) => {
                const next = event.target.value
                if (isLogLevel(next)) setLogLevel(next)
              }}
            >
              {LOG_LEVELS.map((level) => (
                <option key={level.value} value={level.value}>
                  {t(level.labelKey)}
                </option>
              ))}
            </Select>
          </label>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={() => void saveLogLevel()}
              disabled={loading || savingLog}
              data-testid="save-log-level"
            >
              {savingLog ? <LoaderCircle className="animate-spin" /> : <Save />}
              {t('common.save')}
            </Button>
            {logMessage && (
              <span
                className="flex items-center gap-1 text-sm text-muted-foreground"
                role="status"
                data-testid="log-settings-message"
              >
                {isSavedMessage(logMessage) && <Check className="h-4 w-4" />}
                {logMessage}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t('settings.log.hint')}</p>
        </CardContent>
      </Card>
    </div>
  )
}
