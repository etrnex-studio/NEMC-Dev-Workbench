import type { RouteRecordRaw } from 'vue-router'

const groupKey = 'nav.groups.create'

export const projectsRoutes: RouteRecordRaw[] = [
  {
    path: '/projects',
    name: 'projects',
    component: () => import('./views/ProjectsView.vue'),
    meta: { titleKey: 'nav.projects', groupKey }
  },
  {
    path: '/projects/import/mcstudio',
    name: 'projectsImportMcStudio',
    component: () => import('./views/McStudioImportView.vue'),
    meta: { titleKey: 'projects.mcstudio.title', groupKey }
  },
  {
    path: '/saves',
    name: 'saves',
    component: () => import('./views/TestSavesView.vue'),
    meta: { titleKey: 'nav.saves', groupKey }
  },
  {
    path: '/projects/:id',
    name: 'projectDetail',
    component: () => import('./views/ProjectDetailView.vue'),
    meta: { titleKey: 'projects.detail.title', groupKey }
  }
]
