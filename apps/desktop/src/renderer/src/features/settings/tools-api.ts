import type { McdkOptions, McdkPathTarget } from '../../../../shared/dto/mcdk'
import type { PythonModuleId } from '../../../../shared/dto/python-env'
import type { StorageCleanable } from '../../../../shared/dto/storage'
import { subscribe } from '../../ipc/client'
import { invoke } from '../../ipc/invoke'

/** 开发套件（MCDK、Tracy、Python 环境）与存储设置的 IPC 调用；组件只通过这里访问主进程。 */
export const toolsApi = {
  mcdkStatus: () => invoke('mcdk:status', null),
  mcdkDetect: () => invoke('mcdk:detect', null),
  mcdkChoose: () => invoke('mcdk:choose-path', null),
  mcdkReset: () => invoke('mcdk:reset-path', null),
  mcdkDownload: () => invoke('mcdk:download', null),
  mcdkOpenFolder: () => invoke('mcdk:open-folder', null),
  mcdkCheckUpdate: () => invoke('mcdk:check-update', null),
  tracyStatus: () => invoke('tracy:status', null),
  tracyChoose: () => invoke('tracy:choose-path', null),
  tracyReset: () => invoke('tracy:reset-path', null),
  tracyDownload: () => invoke('tracy:download', null),
  tracyOpenFolder: () => invoke('tracy:open-folder', null),
  tracyOpen: () => invoke('tracy:open', null),
  pythonStatus: () => invoke('python-env:status', null),
  pythonDetect: () => invoke('python-env:detect', null),
  pythonChoose: () => invoke('python-env:choose-path', null),
  pythonReset: () => invoke('python-env:reset-path', null),
  pythonInstall: (module: PythonModuleId) => invoke('python-env:install', { module }),
  pythonEnsurePip: () => invoke('python-env:ensure-pip', null),
  pythonCancelInstall: () => invoke('python-env:cancel-install', null),
  mcdkOptions: () => invoke('mcdk:options', null),
  mcdkOptionsUpdate: (options: McdkOptions) => invoke('mcdk:options-update', options),
  mcdkOptionsChoose: (target: McdkPathTarget) => invoke('mcdk:options-choose', { target }),
  mcdkOptionsReset: () => invoke('mcdk:options-reset', null),
  onMcdkOptionsChanged: (listener: (options: McdkOptions) => void) =>
    subscribe('mcdk:options-changed', listener),
  onTestingChanged: (listener: (event: { projectId: string }) => void) =>
    subscribe('testing:changed', listener),
  storage: () => invoke('storage:overview', null),
  storageChoose: () => invoke('storage:choose-root', null),
  storageReset: () => invoke('storage:reset-root', null),
  storageClean: (category: StorageCleanable) => invoke('storage:clean', { category }),
  storageOpen: () => invoke('storage:open-folder', null),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
