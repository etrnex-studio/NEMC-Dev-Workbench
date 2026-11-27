import type { RouteRecordRaw } from 'vue-router'

/** 手机版组件的新建与编辑（:id 为 new 表示新建），以及从项目平台页发起的直接推送。 */
export const editorRoutes: RouteRecordRaw[] = [
  {
    path: '/listing/push',
    name: 'listingPush',
    component: () => import('./views/DirectPushView.vue'),
    meta: { titleKey: 'nav.listing', groupKey: 'nav.groups.works', listingTab: 'listing' }
  },
  {
    path: '/listing/edit/:id',
    name: 'listingEdit',
    component: () => import('./views/EditorView.vue'),
    meta: { titleKey: 'nav.listing', groupKey: 'nav.groups.works', listingTab: 'listing' }
  }
]
