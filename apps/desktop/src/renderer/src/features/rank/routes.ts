import type { RouteRecordRaw } from 'vue-router'

export const rankRoutes: RouteRecordRaw[] = [
  {
    path: '/rank',
    name: 'rank',
    component: () => import('./views/RankView.vue'),
    meta: { titleKey: 'nav.rank', groupKey: 'nav.groups.data' }
  }
]
