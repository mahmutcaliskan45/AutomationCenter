import { useEffect, useState } from 'react'
import { Check, LoaderCircle, Save } from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'

export function SettingsPage(): React.JSX.Element {
  const [retentionDays, setRetentionDays] = useState(14)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let mounted = true
    void window.api.settings.get<number>('trashRetentionDays').then((value) => {
      if (!mounted) return
      if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 365) {
        setRetentionDays(value)
      }
      setLoading(false)
    })
    return () => {
      mounted = false
    }
  }, [])

  async function save(): Promise<void> {
    setSaving(true)
    setMessage('')
    const result = await window.api.settings.set('trashRetentionDays', retentionDays)
    setSaving(false)
    setMessage(result.ok ? 'Ayar kaydedildi.' : result.error)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ayarlar</h1>
        <p className="mt-1 text-sm text-muted-foreground">Uygulama tercihlerini yönetin.</p>
      </div>
      <Card className="max-w-2xl">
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
              type="number"
              min={1}
              max={365}
              step={1}
              value={retentionDays}
              disabled={loading || saving}
              onChange={(event) => {
                const next = Number(event.target.value)
                if (Number.isInteger(next) && next >= 1 && next <= 365) setRetentionDays(next)
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            />
          </label>
          <div className="flex items-center gap-3">
            <Button type="button" onClick={() => void save()} disabled={loading || saving}>
              {saving ? <LoaderCircle className="animate-spin" /> : <Save />}
              Kaydet
            </Button>
            {message && (
              <span className="flex items-center gap-1 text-sm text-muted-foreground" role="status">
                {message === 'Ayar kaydedildi.' && <Check className="h-4 w-4" />}
                {message}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            1 ile 365 gün arasında bir değer girin. İlk değer 14 gündür.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
