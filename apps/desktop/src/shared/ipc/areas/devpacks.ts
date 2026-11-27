/** 开发包的 IPC 契约：检测与管理本机的开发版客户端；路径参数必须是最近一次扫描结果中的路径。 */
import type {
  DevPacksOverview,
  DevPackVerifyProgress,
  DevPackVerifyResult
} from '../../dto/devpacks'

export interface DevPacksContract {
  'devpacks:overview': { request: null; response: DevPacksOverview }
  /** 经系统对话框选择目录并加入设置。 */
  'devpacks:add-dir': { request: null; response: DevPacksOverview }
  'devpacks:remove-dir': { request: { path: string }; response: DevPacksOverview }
  /** null 恢复自动选择（最新的完整版本）。 */
  'devpacks:set-default': {
    request: { version: string; path: string } | null
    response: DevPacksOverview
  }
  /** 逐个计算 MD5 与 patch.json 比对；进度经 devpacks:verify-progress 推送。 */
  'devpacks:verify': { request: { path: string }; response: DevPackVerifyResult }
  'devpacks:cancel-verify': { request: null; response: null }
  'devpacks:open-folder': { request: { path: string }; response: null }
  /** 以版本目录为工作目录启动客户端，追加设置中的额外参数；不带账号与遥测参数。 */
  'devpacks:launch': { request: { path: string }; response: null }
  'devpacks:set-launch-args': { request: { args: string }; response: DevPacksOverview }
  /** 最近一次扫描到的各版本目录的占用空间（字节），按路径给出；统计较慢，单独请求。 */
  'devpacks:sizes': { request: null; response: Record<string, number> }
  /** 打开官方工作站（检查更新与下载开发包都在其中进行）。 */
  'devpacks:open-studio': { request: null; response: null }
}

export interface DevPacksEvents {
  'devpacks:verify-progress': DevPackVerifyProgress
}

export const DEVPACKS_CHANNELS = [
  'devpacks:overview',
  'devpacks:add-dir',
  'devpacks:remove-dir',
  'devpacks:set-default',
  'devpacks:verify',
  'devpacks:cancel-verify',
  'devpacks:open-folder',
  'devpacks:launch',
  'devpacks:set-launch-args',
  'devpacks:sizes',
  'devpacks:open-studio'
] as const satisfies readonly (keyof DevPacksContract)[]

export const DEVPACKS_EVENT_CHANNELS = [
  'devpacks:verify-progress'
] as const satisfies readonly (keyof DevPacksEvents)[]
