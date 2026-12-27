import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppStore } from '@renderer/stores/app-store'
import type { I18nKey } from '../../../../shared/i18n'

import { Sidebar } from './Sidebar'
import { VersionBadge } from './VersionBadge'

/** Pencere başlığı (document.title) için rota → çeviri anahtarı eşlemesi (7 rota). */
const ROUTE_TITLE_KEYS: Record<string, I18nKey> = {
  '/': 'routes.dashboard',
  '/files': 'routes.files',
  '/workspaces': 'routes.workspaces',
  '/pdf': 'routes.pdf',
  '/automations': 'routes.automations',
  '/history': 'routes.history',
  '/settings': 'routes.settings'
}

interface AppLayoutProps {
  children: ReactNode
}

export function AppLayout({ children }: AppLayoutProps): React.JSX.Element {
  const location = useLocation()
  const language = useAppStore((state) => state.language)
  const initLanguage = useAppStore((state) => state.initLanguage)
  const setLanguage = useAppStore((state) => state.setLanguage)
  const { t } = useTranslation()

  // Uygulama açılışında DB'deki dili yükle ve main sürecin dil değişikliği
  // yayınlarına abone ol (settings:language-changed).
  useEffect(() => {
    void initLanguage()
    const unsubscribe = window.api.settings.onLanguageChanged((next) => setLanguage(next))
    return unsubscribe
  }, [initLanguage, setLanguage])

  // <html lang> ve pencere başlığını aktif dile göre güncelle.
  useEffect(() => {
    document.documentElement.lang = language
    const titleKey = ROUTE_TITLE_KEYS[location.pathname] ?? 'routes.dashboard'
    document.title = `${t(titleKey)} — ${t('app.name')}`
  }, [language, location.pathname, t])

  return (
    <div className="flex h-full overflow-hidden bg-background text-foreground">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-end border-b border-border px-6">
          <VersionBadge />
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto p-8">
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>
      </div>
    </div>
  )
}
