import { useEffect, useState } from 'react'
import {
  FileText,
  Files,
  FolderKanban,
  History,
  LayoutDashboard,
  Settings,
  Workflow,
  type LucideIcon
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { cn } from '@renderer/lib/utils'
import type { I18nKey } from '../../../../shared/i18n'

const TRASH_BADGE_INTERVAL_MS = 60_000

interface NavItem {
  to: string
  labelKey: I18nKey
  icon: LucideIcon
  end?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'sidebar.dashboard', icon: LayoutDashboard, end: true },
  { to: '/files', labelKey: 'sidebar.files', icon: Files },
  { to: '/workspaces', labelKey: 'sidebar.workspaces', icon: FolderKanban },
  { to: '/pdf', labelKey: 'sidebar.pdf', icon: FileText },
  { to: '/automations', labelKey: 'sidebar.automations', icon: Workflow },
  { to: '/history', labelKey: 'sidebar.history', icon: History },
  { to: '/settings', labelKey: 'sidebar.settings', icon: Settings }
]

export function Sidebar(): React.JSX.Element {
  const [trashCount, setTrashCount] = useState(0)
  const { t } = useTranslation()

  // Sidebar yalnızca uygulama açılışında mount olur: rozet mount + 60 sn interval
  // + sekme geri geldiğinde yenilenir (route değişiminde ekstra çağrı yapılmaz).
  useEffect(() => {
    let mounted = true
    const refreshBadge = async (): Promise<void> => {
      try {
        const result = await window.api.dashboard.getOverview()
        if (mounted && result.ok) setTrashCount(result.data.stats.trashCount)
      } catch {
        // Rozet bilgilendirme amaçlıdır; hata sessizce yok sayılır.
      }
    }
    void refreshBadge()
    const timer = window.setInterval(() => {
      if (!document.hidden) void refreshBadge()
    }, TRASH_BADGE_INTERVAL_MS)
    const onVisibilityChange = (): void => {
      if (!document.hidden) void refreshBadge()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      mounted = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  const trashBadgeLabel = t('sidebar.trashBadge', { count: trashCount })

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
        <Workflow className="h-5 w-5 text-primary" aria-hidden="true" />
        <span className="truncate text-sm font-semibold tracking-tight">{t('app.name')}</span>
      </div>
      <ScrollArea className="flex-1">
        <nav className="flex flex-col gap-1 p-3" aria-label={t('sidebar.navLabel')}>
          {NAV_ITEMS.map(({ to, labelKey, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
                  isActive && 'bg-accent text-accent-foreground'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t(labelKey)}</span>
              {to === '/history' && trashCount > 0 && (
                <span
                  className="ml-auto rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold leading-none text-muted-foreground"
                  title={trashBadgeLabel}
                  aria-label={trashBadgeLabel}
                  data-testid="sidebar-trash-badge"
                >
                  {trashCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </ScrollArea>
    </aside>
  )
}
