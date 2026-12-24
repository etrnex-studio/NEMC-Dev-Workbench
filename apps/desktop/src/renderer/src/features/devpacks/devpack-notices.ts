/** 开发包页顶部的更新提示：按轨道列出尚未完整安装且未在下载中的正式版与测试版更新。 */
import { resolveDevPackPendingUpdates } from '../../../../shared/devpacks-updates'
import type {
  DevPackDownloadProgress,
  DevPacksOverview,
  DevPackTrack
} from '../../../../shared/dto/devpacks'

export interface DevPackNotice {
  readonly kind: 'official' | 'beta'
  readonly track: DevPackTrack
  readonly version: string
  readonly fromVersion: string | null
  readonly willBecomeDefault: boolean
}

export function devpackNotices(
  overview: DevPacksOverview,
  activeDownload?: DevPackDownloadProgress | null,
  betaCheck = true
): DevPackNotice[] {
  const pending = resolveDevPackPendingUpdates({
    versions: overview.versions,
    officialLatest: overview.officialLatest,
    channels: overview.channels,
    activeDownload: activeDownload ?? overview.activeDownload,
    betaCheck
  })
  return pending.map((item) => ({
    kind: item.track === 'beta' ? 'beta' : 'official',
    track: item.track,
    version: item.version,
    fromVersion: item.fromVersion,
    willBecomeDefault: item.willBecomeDefault
  }))
}
