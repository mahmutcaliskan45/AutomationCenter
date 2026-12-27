import type { I18nKey } from './tr'

/**
 * İngilizce sözlük. `Record<I18nKey, string>` sayesinde tr.ts'te olup burada
 * olmayan (ya da burada olup tr.ts'te olmayan) her anahtar derleme hatasıdır.
 */
export const en: Record<I18nKey, string> = {
  'app.name': 'AutomationCenter',

  'common.save': 'Save',
  'common.saved': 'Setting saved.',
  'common.cancel': 'Cancel',

  'sidebar.navLabel': 'Main menu',
  'sidebar.dashboard': 'Dashboard',
  'sidebar.files': 'Files',
  'sidebar.workspaces': 'Workspaces',
  'sidebar.pdf': 'PDF Tools',
  'sidebar.automations': 'Automations',
  'sidebar.history': 'History',
  'sidebar.settings': 'Settings',
  'sidebar.trashBadge': '${count} items in trash',

  'routes.dashboard': 'Dashboard',
  'routes.files': 'Files',
  'routes.workspaces': 'Workspaces',
  'routes.pdf': 'PDF Tools',
  'routes.automations': 'Automations',
  'routes.history': 'History',
  'routes.settings': 'Settings',

  'dashboard.title': 'Welcome',
  'dashboard.subtitle':
    'A quick look at your saved automations, work profiles, and recent activity.',
  'dashboard.updatedAt': 'Last updated: ${time}',
  'dashboard.refresh': 'Refresh',
  'dashboard.loading': 'Loading overview…',
  'dashboard.error.title': 'Could not load the overview',
  'dashboard.error.unknown': 'Unknown error',
  'dashboard.error.retry': 'Try again',
  'dashboard.refreshError.title': 'Could not refresh the data',

  'dashboard.stats.aria': 'Statistics',
  'dashboard.stats.automations.label': 'Automations',
  'dashboard.stats.automations.sub': 'Saved automations (templates excluded)',
  'dashboard.stats.profiles.label': 'Work Profiles',
  'dashboard.stats.profiles.sub': 'Ready-to-use workspaces',
  'dashboard.stats.runs7.label': 'Last 7 Days',
  'dashboard.stats.runs7.sub': '${count} runs in 30 days',
  'dashboard.stats.runs7.successRate': 'Success rate (30d)',
  'dashboard.stats.trash.label': 'Trash',
  'dashboard.stats.trash.value': '${count} items',
  'dashboard.stats.trash.oldest': ' · oldest ${date}',
  'dashboard.stats.undo.label': 'Undoable Operations',
  'dashboard.stats.undo.subAvailable': 'Can be undone from History',
  'dashboard.stats.undo.subNone': 'Nothing waiting to be undone',

  'dashboard.actions.run': 'Run',
  'dashboard.actions.launch': 'Launch',

  'dashboard.status.success': 'Succeeded',
  'dashboard.status.failed': 'Failed',
  'dashboard.status.running': 'Running',
  'dashboard.status.cancelled': 'Cancelled',
  'dashboard.status.pending': 'Pending',

  'dashboard.topAutomations.title': 'Frequently Used Automations',
  'dashboard.topAutomations.description': 'Most run automations in the last 30 days',
  'dashboard.topAutomations.viewAll': 'All automations',
  'dashboard.topAutomations.emptyNone.title': 'No automations yet',
  'dashboard.topAutomations.emptyNone.description':
    'Create your first automation and your most-used ones will show up here.',
  'dashboard.topAutomations.emptyNone.action': 'Go to Automations',
  'dashboard.topAutomations.emptyRecent.title': 'No automations run in the last 30 days',
  'dashboard.topAutomations.emptyRecent.description': 'Run an automation and it will appear here.',
  'dashboard.topAutomations.rowMeta': '${count} runs in the last 30 days · Last: ${date}',
  'dashboard.topAutomations.unavailable': 'This automation no longer exists',
  'dashboard.topAutomations.running': 'Running…',

  'dashboard.profiles.title': 'Work Profiles',
  'dashboard.profiles.description':
    'Most launched profiles in the last 30 days — start in one click',
  'dashboard.profiles.viewAll': 'View all',
  'dashboard.profiles.emptyNone.title': 'No work profiles yet',
  'dashboard.profiles.emptyNone.description':
    'Create a profile that opens apps, folders, and documents in one click.',
  'dashboard.profiles.emptyNone.action': 'Go to Workspaces',
  'dashboard.profiles.emptyRecent.title': 'No profiles launched in the last 30 days',
  'dashboard.profiles.emptyRecent.description': 'Launch a profile and it will appear here.',
  'dashboard.profiles.rowMeta': '${count} launches in the last 30 days · Last: ${date}',
  'dashboard.profiles.unavailable': 'This profile no longer exists',
  'dashboard.profiles.launching': 'Launching…',

  'dashboard.recentRuns.title': 'Recent Runs',
  'dashboard.recentRuns.description': 'The 10 most recent automation runs',
  'dashboard.recentRuns.viewAll': 'Full history',
  'dashboard.recentRuns.empty.title': 'No runs yet',
  'dashboard.recentRuns.empty.description':
    'Run an automation and its results will be listed here.',
  'dashboard.recentRuns.empty.action': 'Create your first automation',
  'dashboard.recentRuns.table.time': 'Time',
  'dashboard.recentRuns.table.automation': 'Automation',
  'dashboard.recentRuns.table.status': 'Status',
  'dashboard.recentRuns.table.duration': 'Duration',
  'dashboard.recentRuns.table.steps': 'Steps',

  'dashboard.runDialog.title': 'Run automation',
  'dashboard.runDialog.description': 'Run “${name}”? The steps will start right away.',
  'dashboard.ask.title': 'Automation needs your approval',
  'dashboard.ask.message': 'Should the automation continue?',
  'dashboard.ask.confirm': 'Confirm',

  'dashboard.toast.itemMissing': '${name} no longer exists. The list has been refreshed.',
  'dashboard.toast.automationFailedWith': '${name} could not be run: ${error}',
  'dashboard.toast.automationSucceeded': '${name} ran successfully.',
  'dashboard.toast.automationCancelled': '${name} was cancelled.',
  'dashboard.toast.automationFailedDetail': '${name} failed${detail}',
  'dashboard.toast.automationFailedGeneric': '${name} could not be run.',
  'dashboard.toast.profileFailedWith': '${name} could not be started: ${error}',
  'dashboard.toast.profileStarted': '${name} started (${count} steps).',
  'dashboard.toast.appMissingOne': '${names} was not found.',
  'dashboard.toast.appsMissingMany': '${names} were not found.',
  'dashboard.toast.profileFailedDetail': '${name} could not be started${detail}',
  'dashboard.toast.profileFailedGeneric': '${name} could not be started.',

  'settings.title': 'Settings',
  'settings.subtitle': 'Manage application preferences.',

  'settings.theme.title': 'Appearance',
  'settings.theme.description':
    'In this release the interface theme is fixed to dark; a light theme may be added later.',
  'settings.theme.label': 'Theme',
  'settings.theme.value': 'Dark (fixed)',
  'settings.theme.hint': 'Dark theme — fixed in this release. This is a read-only indicator.',

  'settings.language.title': 'Language',
  'settings.language.description': 'This change applies immediately; no restart is needed.',
  'settings.language.label': 'Interface language',
  'settings.language.hint':
    'Your choice is applied right away to the sidebar, dashboard, and settings screens.',

  'settings.trash.title': 'Trash',
  'settings.trash.description':
    'Items in the trash are deleted automatically at app startup once their retention period ends.',
  'settings.trash.retentionLabel': 'Retention period (days)',
  'settings.trash.hint':
    'Enter a value between 1 and 365 days. The initial value is 14 days. The change takes effect at the next automatic cleanup (app startup).',

  'settings.log.title': 'Logging',
  'settings.log.description':
    'Sets the log detail level for the main process. Takes effect as soon as you save.',
  'settings.log.levelLabel': 'Log level',
  'settings.log.hint':
    'The change is applied to the main process log level as soon as it is saved; you do not need to restart the app. Default level: info.',
  'settings.log.saved': 'Setting saved. The new level is active immediately.',
  'settings.log.levels.error': 'Error (error) — errors only',
  'settings.log.levels.warn': 'Warning (warn) — warnings and errors',
  'settings.log.levels.info': 'Info (info) — default',
  'settings.log.levels.debug': 'Debug (debug) — troubleshooting'
}
