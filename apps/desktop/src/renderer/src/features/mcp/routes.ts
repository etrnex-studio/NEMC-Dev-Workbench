import type { RouteRecordRaw } from 'vue-router'

export const mcpRoutes: RouteRecordRaw[] = [
  {
    path: '/mcp',
    name: 'mcp',
    component: () => import('./views/McpView.vue'),
    meta: { titleKey: 'nav.mcp', groupKey: 'nav.groups.tools' }
  }
]
