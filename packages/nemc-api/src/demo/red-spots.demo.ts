import { getRedSpotCnt, readSportRemove } from '../endpoints/endpoints.gen'
import { asRecord, readString } from '../mapping/read'
import type { DemoRoute } from './demo-router'

export interface DemoRedSpots {
  readonly routes: DemoRoute[]
  clearReviewActivity(): void
}

/** 演示平台共享红点状态：集中管理信用分、作品活动与愿望单红点，避免多领域重复注册遮蔽。 */
export function createDemoRedSpots(): DemoRedSpots {
  const state: Record<string, number | string> = {
    CREDIT_POINT_CONFIG_VERSION: 3,
    CREDIT_POINT_PAGE_VIEW: 2,
    unread_pe_review_activity_count: 1,
    WISHLIST_ANALYSIS_TAB: 1
  }
  return {
    clearReviewActivity: () => {
      state['unread_pe_review_activity_count'] = 0
    },
    routes: [
      { method: 'GET', path: getRedSpotCnt.path(), handle: () => ({ ...state }) },
      {
        method: 'POST',
        path: readSportRemove.path(),
        handle: ({ body }) => {
          const b = asRecord(body)
          const type = readString(b['type'])
          if (type === 'CREDIT_POINT_PAGE_VIEW') {
            const raw = b['num']
            if (typeof raw === 'number' && Number.isFinite(raw)) {
              state['CREDIT_POINT_PAGE_VIEW'] = raw
            } else if (typeof raw === 'string' && raw.trim() !== '') {
              state['CREDIT_POINT_PAGE_VIEW'] = raw.trim()
            }
          } else if (type === 'WISHLIST_ANALYSIS_TAB') {
            state['WISHLIST_ANALYSIS_TAB'] = 0
          }
          return {}
        }
      }
    ]
  }
}
