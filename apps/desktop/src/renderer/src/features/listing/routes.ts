import type { RouteRecordRaw } from 'vue-router'

const meta = { titleKey: 'nav.listing', groupKey: 'nav.groups.works', listingTab: 'listing' }

export const listingPageRoutes: RouteRecordRaw[] = [
  {
    path: '/listing',
    name: 'listing',
    component: () => import('./views/ListingView.vue'),
    meta
  },
  {
    path: '/listing/item/:id',
    name: 'listingDetail',
    component: () => import('./views/ListingDetailView.vue'),
    meta
  }
]
