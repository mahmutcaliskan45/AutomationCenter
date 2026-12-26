import { useEffect, useState } from 'react'
import { Check, LoaderCircle, Moon, Save } from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import { Select } from '@renderer/components/ui/select'

const LOG_LEVELS = [
  { value: 'error', label: 'Hata (error) — yalnızca hatalar' },
  { value: 'warn', label: 'Uyarı (warn) — uyarılar ve hatalar' },
  { value: 'info', label: 'Bilgi (info) — varsayılan' },
  { value: 'debug', label: 'Ayrıntılı (debug) — hata ayıklama' }
] as const

type LogLevelValue = (typeof LOG_LEVELS)[number]['value']

function isLogLevel(value: unknown): value is LogLevelValue {
  return typeof value === 'string' && LOG_LEVELS.some((level) => level.value === value)
}

function isSavedMessage(message: string): boolean {
  return message.startsWith('Ayar kaydedildi')
}

export function SettingsPage(): React.JSX.Element {
  const [retentionDays, setRetentionDays] = useState(14)
  const [logLevel, setLogLevel] = useState<LogLevelValue>('info')
  const [loading, setLoading] = useState(true)
  const [savingTrash, setSavingTrash] = useState(false)
  const [savingLog, setSavingLog] = useState(false)
  const [trashMessage, setTrashMessage] = useState('')
  const [logMessage, setLogMessage] = useState('')

  useEffect(() => {
    let mounted = true
    void Promise.all([
      window.api.settings.get<number>('trashRetentionDays'),
      window.api.settings.get<string>('logLevel')
    ]).then(([retention, level]) => {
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
      setLoading(false)
    })
    return () => {
      mounted = false
    }
  }, [])

  async function saveTrash(): Promise<void> {
    setSavingTrash(true)
    setTrashMessage('')
    const result = await window.api.settings.set('trashRetentionDays', retentionDays)
    setSavingTrash(false)
    setTrashMessage(result.ok ? 'Ayar kaydedildi.' : result.error)
  }

  async function saveLogLevel(): Promise<void> {
    setSavingLog(true)
    setLogMessage('')
    const result = await window.api.settings.set('logLevel', logLevel)
    setSavingLog(false)
    setLogMessage(result.ok ? 'Ayar kaydedildi. Yeni seviye anında etkili.' : result.error)
  }

  return (
    <div className="space-y-6" data-testid="settings-page">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ayarlar</h1>
        <p className="mt-1 text-sm text-muted-foreground">Uygulama tercihlerini yönetin.</p>
      </div>

      <Card className="max-w-2xl" data-testid="settings-theme-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Moon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            Görünüm
          </CardTitle>
          <CardDescription>
            Bu sürümde arayüz teması koyu olarak sabittir; açık tema ileride eklenebilir.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex max-w-xs items-center justify-between gap-4 rounded-md border border-border bg-muted/30 px-3 py-2">
            <span className="text-sm text-muted-foreground">Tema</span>
            <span className="text-sm font-medium" data-testid="theme-value" aria-readonly="true">
              Koyu (sabit)
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Koyu tema — bu sürümde sabit. Salt okunur bir göstergedir.
          </p>
        </CardContent>
      </Card>

      <Card className="max-w-2xl" data-testid="settings-trash-card">
        <CardHeader>
          <CardTitle>Çöp Kutusu</CardTitle>
          <CardDescription>
            Çöpteki öğeler saklama süresi dolunca uygulama açılışında otomatik temizlenir.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="block max-w-xs space-y-2 text-sm font-medium" htmlFor="trash-retention">
            Saklama süresi (gün)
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
              Kaydet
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
          <p className="text-xs text-muted-foreground">
            1 ile 365 gün arasında bir değer girin. İlk değer 14 gündür. Değişiklik, sonraki
            otomatik temizleme (uygulama açılışı) çağrısında etkili olur.
          </p>
        </CardContent>
      </Card>

      <Card className="max-w-2xl" data-testid="settings-log-card">
        <CardHeader>
          <CardTitle>Günlük Kaydı</CardTitle>
          <CardDescription>
            Ana sürecin günlük ayrıntı düzeyini belirler. Kaydettiğiniz anda etkili olur.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="block max-w-xs space-y-2 text-sm font-medium" htmlFor="log-level">
            Günlük seviyesi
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
                  {level.label}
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
              Kaydet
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
          <p className="text-xs text-muted-foreground">
            Değişiklik kaydedildiği anda ana süreç günlük seviyesine uygulanır; uygulamayı yeniden
            başlatmanız gerekmez. Varsayılan seviye: info.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
