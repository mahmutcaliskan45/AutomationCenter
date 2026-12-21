import { listExecutorTypes, registerExecutor } from '../registry'
import { askUserExecutor } from './askUser.step'
import { copyFileExecutor } from './copyFile.step'
import { createFolderExecutor } from './createFolder.step'
import { filterFilesExecutor } from './filterFiles.step'
import { launchAppExecutor } from './launchApp.step'
import { mergePdfExecutor } from './mergePdf.step'
import { moveFileExecutor } from './moveFile.step'
import { notifyExecutor } from './notify.step'
import { openDocumentExecutor } from './openDocument.step'
import { openFolderExecutor } from './openFolder.step'
import { reportExecutor } from './report.step'
import { renameFileExecutor } from './renameFile.step'
import { scanFolderExecutor } from './scanFolder.step'
import { splitPdfExecutor } from './splitPdf.step'
import { waitExecutor } from './wait.step'

export function registerCoreExecutors(): void {
  const registered = new Set(listExecutorTypes())
  for (const executor of [
    scanFolderExecutor,
    moveFileExecutor,
    copyFileExecutor,
    renameFileExecutor,
    createFolderExecutor,
    filterFilesExecutor,
    mergePdfExecutor,
    splitPdfExecutor,
    launchAppExecutor,
    openFolderExecutor,
    openDocumentExecutor,
    waitExecutor,
    askUserExecutor,
    notifyExecutor,
    reportExecutor
  ]) {
    if (!registered.has(executor.type)) registerExecutor(executor)
  }
}
