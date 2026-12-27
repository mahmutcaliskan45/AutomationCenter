import { PlaceholderPage } from '@renderer/components/PlaceholderPage'
import { useTranslation } from '@renderer/hooks/useTranslation'

export function PdfToolsPage(): React.JSX.Element {
  const { t } = useTranslation()

  return (
    <PlaceholderPage
      title={t('pdf.toolsPage.title')}
      description={t('pdf.toolsPage.description')}
    />
  )
}
