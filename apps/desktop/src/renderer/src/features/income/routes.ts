import type { RouteRecordRaw } from 'vue-router'

export const incomeRoutes: RouteRecordRaw[] = [
  {
    path: '/income',
    name: 'income',
    component: () => import('./views/IncomeView.vue'),
    meta: { titleKey: 'nav.income', groupKey: 'nav.groups.data' }
  }
]
