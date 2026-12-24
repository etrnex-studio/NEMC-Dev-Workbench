import type { RouteRecordRaw } from 'vue-router'

export const devdocsRoutes: RouteRecordRaw[] = [
  {
    path: '/devdocs/:section(new-guide|new-mcguide|new-api|mcguide|mcdocs|mconline)?',
    name: 'devdocs',
    component: () => import('./views/DevDocsView.vue'),
    meta: { titleKey: 'nav.devdocs' }
  }
]
