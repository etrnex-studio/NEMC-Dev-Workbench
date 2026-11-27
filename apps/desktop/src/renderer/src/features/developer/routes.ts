import type { RouteRecordRaw } from 'vue-router'

export const developerRoutes: RouteRecordRaw[] = [
  {
    path: '/developer',
    name: 'developer',
    component: () => import('./views/DeveloperCenterView.vue'),
    meta: { titleKey: 'nav.developer', groupKey: 'nav.groups.account' }
  }
]
