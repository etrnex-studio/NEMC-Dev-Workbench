import type { RouteRecordRaw } from 'vue-router'

/** 单组件数据页的查询参数：name 名称、type 资源类型、status 状态、price 定价类型、icon 图标地址。 */
export const analyticsRoutes: RouteRecordRaw[] = [
  {
    path: '/analytics',
    name: 'analytics',
    component: () => import('./views/AnalyticsView.vue'),
    meta: { titleKey: 'nav.analytics', groupKey: 'nav.groups.data' }
  },
  {
    path: '/analytics/item/:id',
    name: 'analyticsItem',
    component: () => import('./views/ItemDataView.vue'),
    meta: { titleKey: 'analytics.item.title', groupKey: 'nav.groups.data' }
  }
]
