import type { ReactNode } from 'react'
import { ListFilter, RefreshCw } from 'lucide-react'

import { Button } from '@renderer/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import { Input } from '@renderer/components/ui/input'
import { useTranslation } from '@renderer/hooks/useTranslation'
import type { FilterFormValues } from './fileFormat'

interface FileFilterBarProps {
  values: FilterFormValues
  onChange: (values: FilterFormValues) => void
  onClear: () => void
  disabled?: boolean
}

function Field({
  label,
  htmlFor,
  children
}: {
  label: string
  htmlFor: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  )
}

export function FileFilterBar({
  values,
  onChange,
  onClear,
  disabled = false
}: FileFilterBarProps): React.JSX.Element {
  const { t } = useTranslation()

  function update<K extends keyof FilterFormValues>(key: K, value: FilterFormValues[K]): void {
    onChange({ ...values, [key]: value })
  }

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4 space-y-0 p-4 pb-2">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-sm">
            <ListFilter className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            {t('files.filterBar.title')}
          </CardTitle>
          <CardDescription className="text-xs">
            {t('files.filterBar.description')}
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          data-testid="filter-clear"
          onClick={onClear}
          disabled={disabled}
        >
          <RefreshCw aria-hidden="true" />
          {t('files.filterBar.clear')}
        </Button>
      </CardHeader>
      <CardContent className="p-4 pt-2">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t('files.filterBar.extensions.label')} htmlFor="filter-extensions">
            <Input
              id="filter-extensions"
              data-testid="filter-extensions"
              placeholder="pdf, docx, xlsx"
              value={values.extensions}
              onChange={(event) => update('extensions', event.target.value)}
              disabled={disabled}
            />
          </Field>
          <Field label={t('files.filterBar.nameContains.label')} htmlFor="filter-name">
            <Input
              id="filter-name"
              data-testid="filter-name"
              placeholder={t('files.filterBar.nameContains.placeholder')}
              value={values.nameContains}
              onChange={(event) => update('nameContains', event.target.value)}
              disabled={disabled}
            />
          </Field>
          <Field label={t('files.filterBar.minSize.label')} htmlFor="filter-min-size">
            <Input
              id="filter-min-size"
              data-testid="filter-min-size"
              type="number"
              min={0}
              step={0.1}
              placeholder="0"
              value={values.minSizeMb}
              onChange={(event) => update('minSizeMb', event.target.value)}
              disabled={disabled}
            />
          </Field>
          <Field label={t('files.filterBar.maxSize.label')} htmlFor="filter-max-size">
            <Input
              id="filter-max-size"
              data-testid="filter-max-size"
              type="number"
              min={0}
              step={0.1}
              placeholder="10"
              value={values.maxSizeMb}
              onChange={(event) => update('maxSizeMb', event.target.value)}
              disabled={disabled}
            />
          </Field>
          <Field label={t('files.filterBar.modifiedAfter.label')} htmlFor="filter-after">
            <Input
              id="filter-after"
              data-testid="filter-after"
              type="date"
              value={values.modifiedAfter}
              onChange={(event) => update('modifiedAfter', event.target.value)}
              disabled={disabled}
            />
          </Field>
          <Field label={t('files.filterBar.modifiedBefore.label')} htmlFor="filter-before">
            <Input
              id="filter-before"
              data-testid="filter-before"
              type="date"
              value={values.modifiedBefore}
              onChange={(event) => update('modifiedBefore', event.target.value)}
              disabled={disabled}
            />
          </Field>
        </div>
      </CardContent>
    </Card>
  )
}
