import type { RouteRecordRaw } from 'vue-router'

export const messagesRoutes: RouteRecordRaw[] = [
  {
    path: '/messages',
    name: 'messages',
    component: () => import('./views/MessagesView.vue'),
    meta: { titleKey: 'nav.messages' }
  },
  {
    path: '/support',
    name: 'support',
    component: () => import('./views/SupportView.vue'),
    meta: { titleKey: 'community.support.title' }
  }
]
