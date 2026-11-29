/** 应用内更新：只在 Windows 的安装版中可用，开发模式与其他系统为 unsupported 并说明原因。 */

/** dev 为开发模式（应用没有打包）；platform 为不是 Windows。 */
export type UpdateUnsupportedReason = 'dev' | 'platform'

/** 发布渠道标签：由 SemVer 预发布段判定。 */
export type UpdateReleaseChannel = 'stable' | 'alpha' | 'beta' | 'rc' | 'prerelease'

/** 按版本号判定发布类型（无预发布段为稳定版，其余区分 alpha / beta / rc / 通用测试版）。 */
export function releaseChannelOf(version: string): UpdateReleaseChannel {
  const clean = version.trim().replace(/^v/i, '').split('+')[0] ?? ''
  const dash = clean.indexOf('-')
  if (dash < 0) return 'stable'
  const tag = clean.slice(dash + 1).toLowerCase()
  if (tag.startsWith('alpha')) return 'alpha'
  if (tag.startsWith('beta')) return 'beta'
  if (tag.startsWith('rc')) return 'rc'
  return 'prerelease'
}

/** 发现新版本时的元信息，下载中与已下载状态也保留供更新日志弹窗展示。 */
export interface UpdateReleaseMeta {
  readonly version: string
  readonly releaseName?: string
  readonly releaseDate?: string
  /** Markdown 格式的发布说明（HTML 已在主进程转换）。 */
  readonly notes?: string
}

/** 更新的当前状态；检查与下载的失败也是一种状态（error），code 为失败码。 */
export type UpdateStatus =
  | { readonly state: 'unsupported'; readonly reason: UpdateUnsupportedReason }
  | { readonly state: 'idle' }
  | { readonly state: 'checking' }
  | ({ readonly state: 'available' } & UpdateReleaseMeta)
  | { readonly state: 'not-available' }
  | ({ readonly state: 'downloading'; readonly percent: number } & UpdateReleaseMeta)
  | ({ readonly state: 'downloaded' } & UpdateReleaseMeta)
  | { readonly state: 'error'; readonly code: string }
