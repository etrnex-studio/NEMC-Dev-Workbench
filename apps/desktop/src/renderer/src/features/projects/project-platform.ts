/** 项目在开发者平台上的状态：由绑定的组件详情得到，用于筛选、分组、卡片与右侧面板。 */
import { compareVersions } from '@workbench/shared'
import type { ListingStatus } from '../../../../shared/dto/listing'
import type { ProjectCard } from '../../../../shared/dto/projects'

export interface PlatformInfo {
  readonly componentId: string
  readonly status: ListingStatus
  /** 平台上的资源版本；没有时为空字符串。 */
  readonly version: string
  readonly playPlan: boolean
  /** 平台资源类别（pri_type）。 */
  readonly category: number
}

/** 组件 ID → 平台信息；读取失败（例如不是当前账号的组件）为 null，尚未读取的不在表中。 */
export type PlatformMap = ReadonlyMap<string, PlatformInfo | null>

export type TagTone = 'default' | 'info' | 'success' | 'warning' | 'error'

const REVIEWING: readonly ListingStatus[] = [
  'reviewing',
  'preparing',
  'scheduled',
  'selfTest',
  'selfTestPreparing',
  'onlinePreparing'
]
const TODO: readonly ListingStatus[] = ['draft', 'rejected']
const DONE: readonly ListingStatus[] = ['online', 'accepted']

export const STATUS_TONES: Readonly<Record<ListingStatus, TagTone>> = {
  online: 'success',
  accepted: 'success',
  rejected: 'error',
  reviewing: 'info',
  preparing: 'default',
  draft: 'default',
  scheduled: 'warning',
  selfTest: 'info',
  selfTestPreparing: 'default',
  onlinePreparing: 'default',
  unknown: 'default'
}

/** 第一个读到平台信息的绑定组件。 */
export function platformOf(project: ProjectCard, map: PlatformMap): PlatformInfo | null {
  for (const id of project.componentIds) {
    const info = map.get(id)
    if (info) return info
  }
  return null
}

/** a 是否比 b 新（点分数字）。 */
export const newerVersion = (a: string, b: string): boolean => compareVersions(a, b) > 0

/** 已上架或已通过，且本地版本比平台上的新：可以发布更新。 */
export function canUpdate(project: ProjectCard, info: PlatformInfo | null): boolean {
  return Boolean(
    info &&
    DONE.includes(info.status) &&
    project.version &&
    info.version &&
    newerVersion(project.version, info.version)
  )
}

export const isReviewing = (info: PlatformInfo | null): boolean =>
  info !== null && REVIEWING.includes(info.status)
export const isTodo = (info: PlatformInfo | null): boolean =>
  info !== null && TODO.includes(info.status)
export const isDone = (info: PlatformInfo | null): boolean =>
  info !== null && DONE.includes(info.status)
