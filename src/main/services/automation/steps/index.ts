import { listExecutorTypes, registerExecutor } from '../registry'
import { copyFileExecutor } from './copyFile.step'
import { createFolderExecutor } from './createFolder.step'
import { moveFileExecutor } from './moveFile.step'
import { renameFileExecutor } from './renameFile.step'
import { scanFolderExecutor } from './scanFolder.step'

export function registerCoreExecutors(): void {
  const registered = new Set(listExecutorTypes())
  for (const executor of [
    scanFolderExecutor,
    moveFileExecutor,
    copyFileExecutor,
    renameFileExecutor,
    createFolderExecutor
  ]) {
    if (!registered.has(executor.type)) registerExecutor(executor)
  }
}
