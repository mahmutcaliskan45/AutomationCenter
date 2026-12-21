import { Navigate, Route, Routes } from 'react-router-dom'

import { AutomationsPage } from '@renderer/features/automations/AutomationsPage'
import { DashboardPage } from '@renderer/features/dashboard/DashboardPage'
import { FilesPage } from '@renderer/features/files/FilesPage'
import { HistoryPage } from '@renderer/features/history/HistoryPage'
import { PdfToolsPage } from '@renderer/features/pdf/PdfToolsPage'
import { ProfilesPage } from '@renderer/features/profiles/ProfilesPage'
import { SettingsPage } from '@renderer/features/settings/SettingsPage'

export function AppRoutes(): React.JSX.Element {
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/files" element={<FilesPage />} />
      <Route path="/workspaces" element={<ProfilesPage />} />
      <Route path="/pdf" element={<PdfToolsPage />} />
      <Route path="/automations" element={<AutomationsPage />} />
      <Route path="/history" element={<HistoryPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
