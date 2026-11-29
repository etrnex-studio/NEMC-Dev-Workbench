/**
 * electron-updater 的适配：只在 Windows 的安装版中创建。签名校验按打包写入的 app-update.yml：
 * 未签名的构建里没有 publisherName，下载的安装程序不做签名校验（electron-builder.yml 的 verifyUpdateCodeSignature）。
 */
import { app } from 'electron'
import { NsisUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import type { UpdateUnsupportedReason } from '../../shared/dto/updater'
import type { Logger } from './logger'

/** 发现的新版本；notes 为发布说明原文（GitHub 发布页为 HTML 或 Markdown）。 */
export interface FoundUpdate {
  readonly version: string
  readonly releaseName?: string | null
  readonly releaseDate?: string | null
  readonly notes: string | null
}

export interface UpdateCheckOptions {
  /** 是否接收预发布版本（alpha / beta / rc 等）。 */
  readonly allowPrerelease: boolean
}

export interface AppUpdaterPort {
  /** 检查更新；没有新版本时为 null，失败时抛出。 */
  check(options: UpdateCheckOptions): Promise<FoundUpdate | null>
  /** 下载 check 发现的版本，进度为 0–100；失败时抛出。 */
  download(onProgress: (percent: number) => void): Promise<void>
  /** 退出并静默安装，安装完成后重新启动应用。 */
  install(): void
}

/** 不能使用应用内更新的原因；可以使用时为 null。 */
export function updaterUnsupported(): UpdateUnsupportedReason | null {
  if (process.platform !== 'win32') return 'platform'
  return app.isPackaged ? null : 'dev'
}

/** 日志只留第一行：electron-updater 的错误里带完整的响应头与调用栈。 */
const firstLine = (message: unknown): string =>
  String(message instanceof Error ? message.message : message).split('\n')[0] ?? ''

function notesOf(info: UpdateInfo): string | null {
  const notes = info.releaseNotes
  if (typeof notes === 'string') return notes
  if (Array.isArray(notes)) return notes.map((item) => item.note ?? '').join('\n\n')
  return null
}

export function createAppUpdater(logger: Logger): AppUpdaterPort {
  const updater = new NsisUpdater()
  updater.autoDownload = false
  updater.autoInstallOnAppQuit = true
  // electron-updater 在当前版本含预发布段时默认允许测试版，这里显式关闭，由设置控制
  updater.allowPrerelease = false
  updater.logger = {
    info: (message: unknown) => logger.info('updater', firstLine(message)),
    warn: (message: unknown) => logger.warn('updater', firstLine(message)),
    error: (message: unknown) => logger.warn('updater', firstLine(message)),
    debug: (message: string) => logger.debug('updater', firstLine(message))
  }
  return {
    async check({ allowPrerelease }) {
      updater.allowPrerelease = allowPrerelease
      const result = await updater.checkForUpdates()
      if (!result?.isUpdateAvailable) return null
      const info = result.updateInfo
      return {
        version: info.version,
        releaseName: info.releaseName ?? null,
        releaseDate: info.releaseDate ?? null,
        notes: notesOf(info)
      }
    },
    async download(onProgress) {
      const listener = (info: ProgressInfo) => onProgress(info.percent)
      updater.on('download-progress', listener)
      try {
        await updater.downloadUpdate()
      } finally {
        updater.off('download-progress', listener)
      }
    },
    install: () => updater.quitAndInstall(true, true)
  }
}
