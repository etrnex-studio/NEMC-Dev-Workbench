import type { RouteRecordRaw } from 'vue-router'

export const devdocsRoutes: RouteRecordRaw[] = [
  {
    path: '/devdocs/:section(mcguide|mcdocs|mconline)?',
    name: 'devdocs',
    component: () => import('./views/DevDocsView.vue'),
    meta: { titleKey: 'nav.devdocs' }
  }
]
