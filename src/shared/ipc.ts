export const IPC = {
  appGetVersion: 'app:getVersion',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  safeRootsList: 'safe-roots:list',
  safeRootsAdd: 'safe-roots:add',
  safeRootsRemove: 'safe-roots:remove',
  filesScan: 'files:scan',
  filesPreviewMove: 'files:previewMove',
  filesMove: 'files:move',
  filesPreviewCopy: 'files:previewCopy',
  filesCopy: 'files:copy',
  filesPreviewRename: 'files:previewRename',
  filesRename: 'files:rename',
  filesCreateFolder: 'files:createFolder',
  filesAnalyze: 'files:analyze',
  filesFindDuplicates: 'files:find-duplicates',
  filesDeepAnalyze: 'files:deep-analyze',
  filesDuplicatesProgress: 'files:duplicates-progress',
  filesDeepAnalyzeProgress: 'files:deep-analyze-progress',
  filesPickFolder: 'files:pickFolder',
  filesPickFiles: 'files:pickFiles'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]
