import type { RouteRecordRaw } from 'vue-router'

export const devpacksRoutes: RouteRecordRaw[] = [
  {
    path: '/devpacks',
    name: 'devpacks',
    component: () => import('./views/DevPacksView.vue'),
    meta: { titleKey: 'nav.devpacks' }
  }
]
