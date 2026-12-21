import { useEffect } from 'react'

import { useAppStore } from '@renderer/stores/app-store'

export function VersionBadge(): React.JSX.Element {
  const version = useAppStore((state) => state.version)
  const loadVersion = useAppStore((state) => state.loadVersion)

  useEffect(() => {
    void loadVersion()
  }, [loadVersion])

  return (
    <span
      className="rounded-md border border-border bg-secondary px-2 py-1 font-mono text-xs text-muted-foreground"
      title="Uygulama sürümü"
    >
      {version ? `v${version}` : 'yükleniyor…'}
    </span>
  )
}
