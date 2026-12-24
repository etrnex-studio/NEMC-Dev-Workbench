/** 开发包分轨道更新判定：按 stable/beta 轨道各自比较版本号，杜绝高版本 Beta 向低版本正式版倒退提示。 */
import { compareVersions } from '@workbench/shared'
import { newestFirst } from './devpacks-version'
import type {
  DevPackChannelsView,
  DevPackDownloadProgress,
  DevPackDownloadStage,
  DevPackStatus,
  DevPackTrack
} from './dto/devpacks'

const ACTIVE_DOWNLOAD_STAGES: ReadonlySet<DevPackDownloadStage> = new Set([
  'manifest',
  'preflight',
  'copying',
  'downloading',
  'verifying'
])

export const isDevPackDownloadActive = (stage: DevPackDownloadStage): boolean =>
  ACTIVE_DOWNLOAD_STAGES.has(stage)

interface DevPackVersionLike {
  readonly version: string
  readonly status: DevPackStatus
}

export interface DevPackPendingUpdate {
  readonly track: DevPackTrack
  readonly version: string
  /** 本机同轨道（或可升级基准）旧版本号；首次安装或无本机完整版本时为 null。 */
  readonly fromVersion: string | null
  /** 下载完成后该版本是否会成为全局默认版本（版本号高于当前默认或本机无完整版本）。 */
  readonly willBecomeDefault: boolean
}

export interface PendingUpdateInput {
  readonly versions: readonly DevPackVersionLike[]
  readonly officialLatest: string | null
  readonly channels: DevPackChannelsView | null
  readonly activeDownload?: DevPackDownloadProgress | null
  /** 是否开启 Beta 测试版更新提醒（默认 true）。 */
  readonly betaCheck?: boolean
}

/** 判定本机已安装版本所属轨道：先查远端轨道名单，再按是否高于官方最新正式版兜底。 */
export function classifyLocalDevPackTrack(
  version: string,
  channels: DevPackChannelsView | null,
  officialLatest?: string | null
): DevPackTrack {
  if (channels?.tracks.beta.versions.some((v) => v.version === version)) return 'beta'
  if (channels?.tracks.stable.versions.some((v) => v.version === version)) return 'stable'
  const stableRef = channels?.tracks.stable.recommendedVersion ?? officialLatest ?? null
  if (stableRef && compareVersions(version, stableRef) > 0) return 'beta'
  return 'stable'
}

function newestVersionOf(versions: readonly DevPackVersionLike[]): string | null {
  if (versions.length === 0) return null
  return [...versions].sort((a, b) => newestFirst(a.version, b.version))[0]?.version ?? null
}

function isDownloading(
  activeDownload: DevPackDownloadProgress | null | undefined,
  version: string
): boolean {
  return Boolean(
    activeDownload &&
    activeDownload.version === version &&
    isDevPackDownloadActive(activeDownload.stage)
  )
}

function resolveStableUpdate(
  input: PendingUpdateInput,
  okVersions: readonly DevPackVersionLike[],
  newestOk: string | null
): DevPackPendingUpdate | null {
  const stableLatest = input.channels?.tracks.stable.recommendedVersion ?? input.officialLatest
  if (!stableLatest || isDownloading(input.activeDownload, stableLatest)) return null
  if (okVersions.some((v) => v.version === stableLatest)) return null

  if (okVersions.length === 0) {
    return { track: 'stable', version: stableLatest, fromVersion: null, willBecomeDefault: true }
  }
  const localStableOk = okVersions.filter(
    (v) => classifyLocalDevPackTrack(v.version, input.channels, stableLatest) === 'stable'
  )
  const newestStableOk = newestVersionOf(localStableOk)
  if (!newestStableOk || compareVersions(stableLatest, newestStableOk) <= 0) return null
  return {
    track: 'stable',
    version: stableLatest,
    fromVersion: newestStableOk,
    willBecomeDefault: !newestOk || compareVersions(stableLatest, newestOk) > 0
  }
}

function isNewerThan(candidate: string, baseline: string | null): boolean {
  return baseline === null || compareVersions(candidate, baseline) > 0
}

function resolveBetaUpdate(
  input: PendingUpdateInput,
  okVersions: readonly DevPackVersionLike[],
  newestOk: string | null
): DevPackPendingUpdate | null {
  if (input.betaCheck === false) return null
  const betaLatest = input.channels?.tracks.beta.recommendedVersion ?? null
  if (!betaLatest || isDownloading(input.activeDownload, betaLatest)) return null
  if (okVersions.some((v) => v.version === betaLatest)) return null
  const stableLatest = input.channels?.tracks.stable.recommendedVersion ?? input.officialLatest
  if (!isNewerThan(betaLatest, stableLatest) || !isNewerThan(betaLatest, newestOk)) return null
  return { track: 'beta', version: betaLatest, fromVersion: newestOk, willBecomeDefault: true }
}

/** 计算当前应提醒的开发包更新（正式版与测试版按轨道独立计算，严格保证升级方向不倒退）。 */
export function resolveDevPackPendingUpdates(input: PendingUpdateInput): DevPackPendingUpdate[] {
  const okVersions = input.versions.filter((v) => v.status === 'ok')
  const newestOk = newestVersionOf(okVersions)
  const out: DevPackPendingUpdate[] = []
  const stable = resolveStableUpdate(input, okVersions, newestOk)
  if (stable) out.push(stable)
  const beta = resolveBetaUpdate(input, okVersions, newestOk)
  if (beta) out.push(beta)
  return out
}
