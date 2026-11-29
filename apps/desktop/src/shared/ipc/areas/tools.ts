/** 开发套件（mcdk、tracy、python-env 模块）的 IPC 契约：可执行文件只能经系统对话框选择或从发布页下载。 */
import type { DownloadProgress } from '../../dto/download'
import type {
  McdkCliResult,
  McdkDownloadResult,
  McdkOptions,
  McdkPathTarget,
  McdkStatus,
  McdkUpdate
} from '../../dto/mcdk'
import type { PythonEnvStatus, PythonInstallOutput, PythonModuleId } from '../../dto/python-env'
import type { TracyStatus } from '../../dto/tracy'

export interface ToolsContract {
  'mcdk:status': { request: null; response: McdkStatus }
  /** 重新查找，包括扫描常见位置。 */
  'mcdk:detect': { request: null; response: McdkStatus }
  'mcdk:choose-path': { request: null; response: McdkStatus }
  'mcdk:reset-path': { request: null; response: McdkStatus }
  /** 从发布页下载 latest，按发布页给出的 SHA256 校验后安装。 */
  'mcdk:download': { request: null; response: McdkDownloadResult }
  'mcdk:open-folder': { request: null; response: null }
  /** 发布页上有没有更新的版本（每次运行应用只查一次）。 */
  'mcdk:check-update': { request: null; response: McdkUpdate }
  'mcdk:options': { request: null; response: McdkOptions }
  /** 路径字段不经界面修改：皮肤只能清除，插件只能删除或修改其他字段。 */
  'mcdk:options-update': { request: McdkOptions; response: McdkOptions }
  'mcdk:options-choose': { request: { target: McdkPathTarget }; response: McdkOptions }
  'mcdk:options-reset': { request: null; response: McdkOptions }
  /** 经主进程离箱运行 mcdk 命令行；拒绝 dc_* 参数。 */
  'mcdk:cli': {
    request: { args: readonly string[]; cwd?: string | null; timeoutMs?: number }
    response: McdkCliResult
  }
  'tracy:status': { request: null; response: TracyStatus }
  'tracy:choose-path': { request: null; response: TracyStatus }
  'tracy:reset-path': { request: null; response: TracyStatus }
  /** 下载锁定版本，按固定的摘要校验后安装。 */
  'tracy:download': { request: null; response: TracyStatus }
  'tracy:open-folder': { request: null; response: null }
  /** 启动 Tracy Profiler（它会列出本机正在运行、可以连接的游戏）。 */
  'tracy:open': { request: null; response: null }
  /** 上次检测的结果；还没有检测过时检测一次。 */
  'python-env:status': { request: null; response: PythonEnvStatus }
  'python-env:detect': { request: null; response: PythonEnvStatus }
  /** 选择的不是 Python 2.7 时拒绝，不保存。 */
  'python-env:choose-path': { request: null; response: PythonEnvStatus }
  'python-env:reset-path': { request: null; response: PythonEnvStatus }
  /**
   * 用检测到的 Python 2.7 的 pip 安装模块（pylint 为校准的版本，sdk 为最新版），结束后重新检测；
   * 输出经 python-env:install-output 推送。没有 pip 时失败码为 pip_missing。
   */
  'python-env:install': { request: { module: PythonModuleId }; response: PythonEnvStatus }
  /** 用 Python 自带的 ensurepip 安装 pip。 */
  'python-env:ensure-pip': { request: null; response: PythonEnvStatus }
  /** 中止正在进行的 pip 或 ensurepip。 */
  'python-env:cancel-install': { request: null; response: null }
}

export interface ToolsEvents {
  'mcdk:download-progress': DownloadProgress
  'mcdk:options-changed': McdkOptions
  'tracy:download-progress': DownloadProgress
  'python-env:install-output': PythonInstallOutput
}

export const TOOLS_CHANNELS = [
  'mcdk:status',
  'mcdk:detect',
  'mcdk:choose-path',
  'mcdk:reset-path',
  'mcdk:download',
  'mcdk:open-folder',
  'mcdk:check-update',
  'mcdk:options',
  'mcdk:options-update',
  'mcdk:options-choose',
  'mcdk:options-reset',
  'mcdk:cli',
  'tracy:status',
  'tracy:choose-path',
  'tracy:reset-path',
  'tracy:download',
  'tracy:open-folder',
  'tracy:open',
  'python-env:status',
  'python-env:detect',
  'python-env:choose-path',
  'python-env:reset-path',
  'python-env:install',
  'python-env:ensure-pip',
  'python-env:cancel-install'
] as const satisfies readonly (keyof ToolsContract)[]

export const TOOLS_EVENT_CHANNELS = [
  'mcdk:download-progress',
  'mcdk:options-changed',
  'tracy:download-progress',
  'python-env:install-output'
] as const satisfies readonly (keyof ToolsEvents)[]
