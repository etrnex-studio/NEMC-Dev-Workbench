/** updater 模块的 IPC 契约：应用内更新的检查、下载与重启安装；状态变化推送给各窗口。 */
import type { UpdateStatus } from '../../dto/updater'

export interface UpdaterContract {
  'updater:status': { request: null; response: UpdateStatus }
  /** 检查结束后返回；检查失败是 error 状态，不是调用失败。 */
  'updater:check': { request: null; response: UpdateStatus }
  /** 下载已发现的新版本，结束后返回；下载失败同样是 error 状态。 */
  'updater:download': { request: null; response: UpdateStatus }
  /** 退出并安装已下载的更新，安装后重新启动。 */
  'updater:install': { request: null; response: null }
}

export const UPDATER_CHANNELS = [
  'updater:status',
  'updater:check',
  'updater:download',
  'updater:install'
] as const satisfies readonly (keyof UpdaterContract)[]

export interface UpdaterEvents {
  'updater:changed': UpdateStatus
}

export const UPDATER_EVENT_CHANNELS = [
  'updater:changed'
] as const satisfies readonly (keyof UpdaterEvents)[]
