import type { RouteRecordRaw } from 'vue-router'

export const marketingRoutes: RouteRecordRaw[] = [
  {
    path: '/platform-features',
    name: 'platformFeatures',
    component: () => import('./views/PlatformFeaturesView.vue'),
    meta: { titleKey: 'nav.platformFeatures', groupKey: 'nav.groups.works' }
  }
]
