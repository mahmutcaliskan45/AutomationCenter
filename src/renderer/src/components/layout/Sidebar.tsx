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
import { cn } from '@renderer/lib/utils'
import { APP_NAME } from '../../../../shared/constants'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Genel Bakış', icon: LayoutDashboard, end: true },
  { to: '/files', label: 'Dosyalar', icon: Files },
  { to: '/workspaces', label: 'Çalışma Alanları', icon: FolderKanban },
  { to: '/pdf', label: 'PDF Araçları', icon: FileText },
  { to: '/automations', label: 'Otomasyonlar', icon: Workflow },
  { to: '/history', label: 'İşlem Geçmişi', icon: History },
  { to: '/settings', label: 'Ayarlar', icon: Settings }
]

export function Sidebar(): React.JSX.Element {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
        <Workflow className="h-5 w-5 text-primary" aria-hidden="true" />
        <span className="truncate text-sm font-semibold tracking-tight">{APP_NAME}</span>
      </div>
      <ScrollArea className="flex-1">
        <nav className="flex flex-col gap-1 p-3" aria-label="Ana menü">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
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
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>
      </ScrollArea>
    </aside>
  )
}
