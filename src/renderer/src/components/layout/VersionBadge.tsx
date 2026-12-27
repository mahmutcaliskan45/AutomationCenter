import { useEffect } from 'react'

import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppStore } from '@renderer/stores/app-store'

export function VersionBadge(): React.JSX.Element {
  const { t } = useTranslation()
  const version = useAppStore((state) => state.version)
  const loadVersion = useAppStore((state) => state.loadVersion)

  useEffect(() => {
    void loadVersion()
  }, [loadVersion])

  return (
    <span
      className="rounded-md border border-border bg-secondary px-2 py-1 font-mono text-xs text-muted-foreground"
      title={t('app.versionTitle')}
    >
      {version ? `v${version}` : t('app.loading')}
    </span>
  )
}
