/** 关联组件能否推送或执行审核类动作：账号、资源类别与项目类型、平台状态依次判断（纯函数）。 */
import { PROJECT_KINDS, type ProjectType } from '@workbench/shared'
import type { ListingStatus } from '../../../../../shared/dto/listing'
import { categoryKey, typeKey } from '../labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** 独立审核类批量动作：不经过保存更新，平台只允许“未提交”状态的组件执行（components.md §3.3）。 */
export type BatchAction = 'selfTest' | 'selfTestNoCheck' | 'applyReview'

/** 推送动作：推送到平台与推送并自测均先调用更新接口，因此均允许未提交、未通过与已上架组件。 */
export type PushKind = 'push' | 'pushSelfTest'

const ACTION_STATUSES: readonly ListingStatus[] = ['draft']
const PUSH_STATUSES: readonly ListingStatus[] = ['draft', 'rejected', 'online']

export const allowedFor = (action: BatchAction | PushKind): readonly ListingStatus[] =>
  action === 'push' || action === 'pushSelfTest' ? PUSH_STATUSES : ACTION_STATUSES

/** 已上架组件在推送时会直接调用更新接口产生待审版本，界面须显式提示。 */
export const isOnlineUpdateTarget = (status: ListingStatus | null): boolean => status === 'online'

export interface Eligibility {
  readonly ok: boolean
  /** 不能执行的原因；可以执行时为空。 */
  readonly reason: string
}

export interface EligibilityInput {
  /** 是否当前账号的组件。 */
  readonly mine: boolean
  readonly status: ListingStatus | null
  /** 组件的资源类别；未读取到为 null。 */
  readonly category: number | null
}

/** 组件类别与项目类型不一致（两者都已知时）。 */
export const categoryMismatch = (type: ProjectType | null, category: number | null): boolean =>
  type !== null && category !== null && PROJECT_KINDS[type].category !== category

/** 先看是否当前账号的组件，再看类别是否与项目类型一致，最后看状态是否允许。 */
export function eligibilityOf(
  input: EligibilityInput,
  rule: { readonly allowed: readonly ListingStatus[]; readonly type: ProjectType | null },
  t: Translate
): Eligibility {
  if (!input.mine) return { ok: false, reason: t('projects.platform.notMine') }
  if (input.category !== null && categoryMismatch(rule.type, input.category)) {
    const component = t(categoryKey(input.category))
    const reason = t('projects.platform.categoryMismatch', {
      component,
      project: t(typeKey(rule.type))
    })
    return { ok: false, reason }
  }
  if (input.status === null) return { ok: false, reason: t('projects.platform.statusUnknown') }
  if (!rule.allowed.includes(input.status)) {
    const status = t(`listing.status.${input.status}`)
    return { ok: false, reason: t('projects.platform.statusBlocked', { status }) }
  }
  return { ok: true, reason: '' }
}
