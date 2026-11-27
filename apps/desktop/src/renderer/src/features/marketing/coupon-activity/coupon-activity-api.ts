import { invoke } from '../../../ipc/invoke'

/** 折扣券活动的 IPC 调用。 */
export const couponActivityApi = {
  list: () => invoke('coupon-activity:list', null),
  join: (activityId: string, discount: number) =>
    invoke('coupon-activity:join', { activityId, discount })
}
