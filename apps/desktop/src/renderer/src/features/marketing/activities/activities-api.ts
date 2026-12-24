import type { DiscountJoinInput, ReviewJoinRequest } from '../../../../../shared/dto/marketing'
import { NO_CATEGORY } from '../../../../../shared/editor-package'
import { invoke } from '../../../ipc/invoke'

/** 折扣特卖与作品活动的 IPC 调用。 */
export const activitiesApi = {
  discount: () => invoke('discount:current', null),
  discountGroup: (activityId: string, moduleId: string) =>
    invoke('discount:group', { activityId, moduleId }),
  joinDiscount: (input: DiscountJoinInput) => invoke('discount:join', input),
  cancelDiscount: (activityId: string, itemId: string) =>
    invoke('discount:cancel', { activityId, itemId }),
  reviewList: (start: number) => invoke('review-activity:list', { start, span: 10 }),
  reviewDetail: (id: string) => invoke('review-activity:detail', { id }),
  reviewModule: (activityId: string, moduleId: string) =>
    invoke('review-activity:module', { activityId, moduleId }),
  upload: (kind: 'image' | 'video') => invoke('review-activity:upload', { kind }),
  uploadRichImageData: (input: { bytes: Uint8Array; fileName: string }) =>
    invoke('editor:upload-file-data', { kind: 'rich', ...NO_CATEGORY, ...input }),
  joinReview: (request: ReviewJoinRequest) => invoke('review-activity:join', request),
  openExternal: (url: string) => invoke('app:open-external', { url })
}

/** 折后价：单价 × 折扣百分比，向下取整（与网页端一致）。 */
export const discounted = (price: number, discount: number): number =>
  Math.floor((price * discount) / 100)
