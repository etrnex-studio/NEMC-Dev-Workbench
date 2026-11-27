/** 开发包页用到的 IPC：目录、默认版本、完整性校验与打开目录；扫描经 devpacks store。 */
import type { DevPackVerifyProgress } from '../../../../shared/dto/devpacks'
import { subscribe } from '../../ipc/client'
import { invoke } from '../../ipc/invoke'

export const devpacksApi = {
  addDir: () => invoke('devpacks:add-dir', null),
  removeDir: (path: string) => invoke('devpacks:remove-dir', { path }),
  setDefault: (target: { version: string; path: string } | null) =>
    invoke('devpacks:set-default', target),
  verify: (path: string) => invoke('devpacks:verify', { path }),
  cancelVerify: () => invoke('devpacks:cancel-verify', null),
  openFolder: (path: string) => invoke('devpacks:open-folder', { path }),
  launch: (path: string) => invoke('devpacks:launch', { path }),
  setLaunchArgs: (args: string) => invoke('devpacks:set-launch-args', { args }),
  sizes: () => invoke('devpacks:sizes', null),
  openStudio: () => invoke('devpacks:open-studio', null),
  onVerifyProgress: (listener: (progress: DevPackVerifyProgress) => void) =>
    subscribe('devpacks:verify-progress', listener)
}
