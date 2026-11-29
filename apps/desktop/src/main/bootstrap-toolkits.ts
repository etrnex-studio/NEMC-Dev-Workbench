/**
 * 组合根的开发套件部分：MCDK 与 Tracy Profiler 的查找、下载与设置，Python 环境的检测与模块安装。下载放在
 * 存储根目录的 toolkits/<上游项目名> 下（随存储位置迁移），公开下载走无 Cookie 的分区并按摘要校验。
 */
import { join } from 'node:path'
import { isOk, type Result } from '@workbench/shared'
import { app } from 'electron'
import type { McdkPathTarget } from '../shared/dto/mcdk'
import { createFileDownloader } from './infra/download-file'
import { findExecutable, hostInfo } from './infra/executables'
import { isFile } from './infra/fs-probe'
import type { FileDialogs } from './infra/file-dialogs'
import { createJsonStore } from './infra/json-store'
import { launchDetached } from './infra/launch-detached'
import type { Logger } from './infra/logger'
import type { AppPaths } from './infra/paths'
import { runProcess, runStreaming } from './infra/process-runner'
import { publicSession } from './infra/public-session'
import { createPublicFetch } from './infra/public-fetch'
import { openPath } from './infra/shell-paths'
import { readTcpTable } from './infra/tcp-table'
import { extractZip } from './infra/zip-archive'
import type { Publish } from './ipc/events'
import {
  createMcdkModule,
  defaultMcdkOptions,
  mcdkOptionsSchema,
  type McdkOptionsDeps
} from './modules/mcdk'
import { createPythonEnvModule } from './modules/python-env'
import type { SettingsService } from './modules/settings'
import { createTracyModule } from './modules/tracy'

/** 存储根目录下放开发套件下载的目录：toolkits/<上游项目名>/<版本>。 */
export const TOOLKITS_DIR = 'toolkits'

interface ToolkitPorts {
  readonly settings: SettingsService
  readonly dialogs: FileDialogs
  readonly publish: Publish
  readonly logger: Logger
  /** 存储根目录（默认资源库）。 */
  readonly storageRoot: () => Promise<Result<string>>
  readonly paths: AppPaths
}

const MCDK_API_PREFIX = 'https://api.github.com/repos/GitHub-Zero123/MCDevTool/'
const DOWNLOAD_TIMEOUT_MS = 5 * 60_000

/** 公开下载走无 Cookie 的内存分区（与开发文档相同），跟随重定向；带超时上限，内容由调用方按摘要校验。 */
const publicDownload = createFileDownloader((url, signal) =>
  publicSession().fetch(url, {
    credentials: 'omit',
    signal: signal ?? AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)
  })
)

/** <存储>/toolkits/<名称>；存储根目录不可用时退回应用数据目录。 */
function toolkitRoot(storageRoot: ToolkitPorts['storageRoot'], name: string) {
  return async (): Promise<string> => {
    const root = await storageRoot()
    return join(isOk(root) ? root.value : app.getPath('userData'), TOOLKITS_DIR, name)
  }
}

/** MCDK 设置里经对话框选择的路径。 */
const OPTION_PATHS: Readonly<Record<McdkPathTarget, Parameters<FileDialogs['choosePath']>[0]>> = {
  skin: { title: 'mcdkSkin', kind: 'file', extensions: ['png'] },
  pluginDir: { title: 'mcdkPluginDir', kind: 'directory' },
  pluginFile: { title: 'mcdkPluginFile', kind: 'file', extensions: ['dll'] }
}

function mcdkOptionDeps(deps: ToolkitPorts): McdkOptionsDeps {
  return {
    store: createJsonStore({
      file: deps.paths.mcdkOptionsFile,
      schema: mcdkOptionsSchema,
      defaults: defaultMcdkOptions,
      logger: deps.logger
    }),
    choose: (target) => deps.dialogs.choosePath(OPTION_PATHS[target]),
    changed: (options) => deps.publish('mcdk:options-changed', options)
  }
}

function createMcdk(deps: ToolkitPorts) {
  return createMcdkModule(
    {
      run: runProcess,
      find: findExecutable,
      host: hostInfo(),
      customPath: {
        get: async () => (await deps.settings.get()).mcdkPath,
        set: async (mcdkPath) => void (await deps.settings.update({ mcdkPath }))
      },
      choose: () =>
        deps.dialogs.choosePath({ title: 'mcdkExecutable', kind: 'file', extensions: ['exe'] }),
      toolsRoot: toolkitRoot(deps.storageRoot, 'MCDevTool'),
      fetchJson: createPublicFetch([MCDK_API_PREFIX]),
      download: publicDownload,
      extract: (zip, dest) => extractZip(zip, dest),
      progress: (received, total) => deps.publish('mcdk:download-progress', { received, total }),
      openPath
    },
    mcdkOptionDeps(deps)
  )
}

function createTracy(deps: ToolkitPorts) {
  return createTracyModule({
    root: toolkitRoot(deps.storageRoot, 'tracy'),
    customPath: {
      get: async () => (await deps.settings.get()).tracyPath,
      set: async (tracyPath) => void (await deps.settings.update({ tracyPath }))
    },
    choose: () =>
      deps.dialogs.choosePath({
        title: 'tracyExecutable',
        kind: 'file',
        extensions: ['exe']
      }),
    download: publicDownload,
    extract: (zip, dest) => extractZip(zip, dest),
    progress: (received, total) => deps.publish('tracy:download-progress', { received, total }),
    openPath,
    launch: launchDetached,
    tcpTable: () => readTcpTable(runProcess)
  })
}

/** 工作台不附带也不下载 Python 与模块（pylint 为 GPL 许可）；用户确认后用其 Python 2.7 的 pip 安装。 */
function createPythonEnv(deps: ToolkitPorts) {
  return createPythonEnvModule({
    run: runProcess,
    stream: runStreaming,
    output: (line) => deps.publish('python-env:install-output', { line }),
    find: findExecutable,
    host: hostInfo(),
    isFile,
    customPath: {
      get: async () => (await deps.settings.get()).pythonPath,
      set: async (pythonPath) => void (await deps.settings.update({ pythonPath }))
    },
    choose: () =>
      deps.dialogs.choosePath({ title: 'pythonExecutable', kind: 'file', extensions: ['exe'] })
  })
}

export function createToolkits(deps: ToolkitPorts) {
  return { mcdk: createMcdk(deps), tracy: createTracy(deps), pythonEnv: createPythonEnv(deps) }
}
