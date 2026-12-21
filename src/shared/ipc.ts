export const IPC = {
  appGetVersion: 'app:getVersion',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  safeRootsList: 'safe-roots:list',
  safeRootsAdd: 'safe-roots:add',
  safeRootsRemove: 'safe-roots:remove'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]
