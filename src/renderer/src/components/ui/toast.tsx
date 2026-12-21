import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react'

import { cn } from '@renderer/lib/utils'

export type ToastKind = 'success' | 'error' | 'info'

interface ToastProps {
  kind: ToastKind
  message: string
  onClose: () => void
}

export function Toast({ kind, message, onClose }: ToastProps): React.JSX.Element {
  const Icon = kind === 'success' ? CheckCircle2 : kind === 'error' ? CircleAlert : Info
  return (
    <div
      role="status"
      data-testid="toast"
      data-kind={kind}
      className={cn(
        'fixed bottom-6 right-6 z-[60] flex max-w-md items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-xl',
        kind === 'success' && 'border-emerald-500/40 bg-emerald-950/95 text-emerald-100',
        kind === 'error' && 'border-red-500/50 bg-red-950/95 text-red-100',
        kind === 'info' && 'border-border bg-card text-card-foreground'
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words">{message}</span>
      <button
        type="button"
        onClick={onClose}
        className="rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
        aria-label="Bildirimi kapat"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
