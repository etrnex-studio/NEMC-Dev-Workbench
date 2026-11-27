import type { RouteRecordRaw } from 'vue-router'

const meta = { titleKey: 'nav.incentive', groupKey: 'nav.groups.data' }

/** 标签记录在查询参数 tab 中（center、history、coupons、rights），切换标签不重建页面。 */
export const incentiveRoutes: RouteRecordRaw[] = [
  {
    path: '/incentive',
    name: 'incentive',
    component: () => import('./views/IncentiveView.vue'),
    meta
  },
  {
    path: '/incentive/activity/:id',
    name: 'incentiveDetail',
    component: () => import('./views/IncentiveDetailView.vue'),
    meta
  }
]
