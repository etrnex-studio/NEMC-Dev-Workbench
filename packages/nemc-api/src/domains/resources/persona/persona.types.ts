import type { ResourceSort, ResourceStatus } from '../common.types'

export type PersonaSortKey = 'id' | 'name' | 'recommended' | 'createdAt' | 'status'

export interface PersonaListQuery {
  readonly id: string
  readonly name: string
  /** 单选；为空时不筛选。 */
  readonly status: string
  readonly start: number
  readonly span: number
  readonly sort?: ResourceSort<PersonaSortKey>
}

export interface PersonaRow {
  readonly id: string
  readonly name: string
  readonly recommended: boolean
  readonly createdAt: number | null
  readonly status: ResourceStatus
  readonly feedback: string
  /** 为 false 时已催促过，按钮禁用。 */
  readonly remindable: boolean
  readonly weakOffline: boolean
  readonly appointOnlineAt: number | null
}

export interface PersonaDetail {
  readonly id: string
  readonly name: string
  readonly priceType: string
  readonly price: number
  readonly descriptionHtml: string
  readonly iconUrl: string
  readonly chargeDesc: string
  readonly recommended: boolean
  /** 品级；没有时为 null。 */
  readonly rarity: number | null
  /** 子部件资源 ID。 */
  readonly partIds: readonly string[]
  readonly dyeing: string
  /** 上架服务器：界面不显示，保存时原样回传。 */
  readonly gameHost: string
}

export interface PersonaPart {
  readonly id: string
  readonly name: string
  /** 所属二级类别（persona_stypeid）。 */
  readonly subTypeId: number
}

export interface PersonaInput {
  readonly name: string
  readonly rarity: number | null
  readonly priceType: string
  readonly price: number
  readonly chargeDesc: string
  readonly recommended: boolean
  readonly dyeing: string
  readonly descriptionHtml: string
  readonly iconUrl: string
  readonly partIds: readonly string[]
  readonly gameHost: string
}

/** 保存结果：平台以 item error 拒绝但已创建时，id 为空、notice 为平台提示。 */
export interface PersonaSaved {
  readonly id: string
  readonly notice: string
}

export type PersonaAction =
  'online' | 'appoint_online' | 'apply_review' | 'cancel_review' | 'remind'
