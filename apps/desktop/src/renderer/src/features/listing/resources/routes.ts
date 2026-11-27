import type { RouteRecordRaw } from 'vue-router'

const meta = (listingTab: string) => ({
  titleKey: 'nav.listing',
  groupKey: 'nav.groups.works',
  listingTab
})

/** 整合包、联机大厅商品、个性化皮肤；子页面通过 listingTab 归属到所在的三级标签。 */
export const resourcesRoutes: RouteRecordRaw[] = [
  {
    path: '/listing/combos',
    name: 'listingCombos',
    component: () => import('./combos/ComboListView.vue'),
    meta: meta('listingCombos')
  },
  {
    path: '/listing/combos/edit/:id',
    name: 'listingComboEdit',
    component: () => import('./combos/ComboEditView.vue'),
    meta: meta('listingCombos')
  },
  {
    path: '/listing/combos/detail/:id',
    name: 'listingComboDetail',
    component: () => import('./combos/ComboDetailView.vue'),
    meta: meta('listingCombos')
  },
  {
    path: '/listing/lobby',
    name: 'listingLobby',
    component: () => import('./lobby/LobbyListView.vue'),
    meta: meta('listingLobby')
  },
  {
    path: '/listing/lobby/:lobbyId/goods',
    name: 'listingLobbyGoods',
    component: () => import('./lobby/LobbyGoodsView.vue'),
    meta: meta('listingLobby')
  },
  {
    path: '/listing/lobby/:lobbyId/edit/:goodsId',
    name: 'listingGoodsEdit',
    component: () => import('./lobby/GoodsEditView.vue'),
    meta: meta('listingLobby')
  },
  {
    path: '/listing/lobby/:lobbyId/detail/:goodsId',
    name: 'listingGoodsDetail',
    component: () => import('./lobby/GoodsDetailView.vue'),
    meta: meta('listingLobby')
  },
  {
    path: '/listing/persona',
    name: 'listingPersona',
    component: () => import('./persona/PersonaListView.vue'),
    meta: meta('listingPersona')
  },
  {
    path: '/listing/persona/edit/:id',
    name: 'listingPersonaEdit',
    component: () => import('./persona/PersonaEditView.vue'),
    meta: meta('listingPersona')
  },
  {
    path: '/listing/persona/detail/:id',
    name: 'listingPersonaDetail',
    component: () => import('./persona/PersonaDetailView.vue'),
    meta: meta('listingPersona')
  }
]
