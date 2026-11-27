/** 激励专区与作品推广券的 IPC 调用；组件只通过这里访问主进程。 */
import type {
  CouponUseRequest,
  IncentiveSubmitRequest,
  IncentiveTag,
  IncentiveValidItemsRequest
} from '../../../../shared/dto/incentive'
import { invoke } from '../../ipc/invoke'

// 激励计划协议与推广位协议共用平台的协议接口，只是 type 不同
const BONUS_AGREEMENT = 'bonus_agreement'

export const incentiveApi = {
  overview: () => invoke('incentive:overview', null),
  activities: (tag: IncentiveTag, start: number) =>
    invoke('incentive:activities', { tag, start, span: 10 }),
  activity: (id: string) => invoke('incentive:activity', { id }),
  signUp: (id: string) => invoke('incentive:sign-up', { id }),
  validItems: (request: IncentiveValidItemsRequest) => invoke('incentive:valid-items', request),
  submitItems: (request: IncentiveSubmitRequest) => invoke('incentive:submit-items', request),
  history: (start: number, span: number) => invoke('incentive:history', { start, span }),
  couponOverview: () => invoke('coupon:overview', null),
  coupons: (start: number) => invoke('coupon:list', { start, span: 12 }),
  useContext: () => invoke('coupon:use-context', null),
  candidates: (keyword: string) => invoke('coupon:candidates', { keyword }),
  useCoupons: (request: CouponUseRequest) => invoke('coupon:use', request),
  usages: (start: number, span: number) => invoke('coupon:usages', { start, span }),
  effect: (id: string) => invoke('coupon:effect', { id }),
  agreement: () => invoke('agreements:get', { type: BONUS_AGREEMENT }),
  answerAgreement: (agree: boolean) =>
    invoke('agreements:answer', { type: BONUS_AGREEMENT, agree }),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
