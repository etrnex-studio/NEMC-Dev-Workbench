/** 关联组件能否推送或执行审核类动作：账号、资源类别与项目类型、平台状态依次判断（纯函数）。 */
import { PROJECT_KINDS, type ProjectType } from '@workbench/shared'
import type { ListingStatus } from '../../../../../shared/dto/listing'
import { categoryKey, typeKey } from '../labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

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
