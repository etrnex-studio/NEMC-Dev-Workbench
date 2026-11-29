<script setup lang="ts">
/** 联机大厅商品列表：游戏名称、上架与库存商品数量，进入商品管理（docs/internal/platform/features/pe-resources.md 二 §4）。 */
import { computed, h, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, NTag, type DataTableColumns } from 'naive-ui'
import type { LobbyRow, LobbySortKey } from '../../../../../../shared/dto/resources'
import EmptyState from '../../../../components/base/EmptyState.vue'
import PageHeader from '../../../../components/base/PageHeader.vue'
import { useLoader } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import { useSessionStore } from '../../../../stores/session.store'
import ListingTabs from '../../tabs/ListingTabs.vue'
import { useListingTabs } from '../../tabs/use-listing-tabs'
import { lobbyApi } from '../resources-api'
import { tableScrollX } from '../../../../components/base/table-width'

type SortState = { key: LobbySortKey; order: 'ascend' | 'descend' } | null

const { t } = useI18n()
const router = useRouter()
const tabs = useListingTabs()
const page = ref(1)
const sort = ref<SortState>(null)
const rows = useLoader(() =>
  lobbyApi.list({
    start: (page.value - 1) * 10,
    span: 10,
    sort: sort.value
      ? { key: sort.value.key, order: sort.value.order === 'ascend' ? 'ASC' : 'DESC' }
      : undefined
  })
)

const sortOrder = (key: LobbySortKey) => (sort.value?.key === key ? sort.value.order : false)

function nameCell(row: LobbyRow) {
  return h('div', { class: 'name' }, [
    h('div', { class: 'name__main' }, [
      h('span', { class: 'name__text' }, row.name),
      row.top
        ? h(NTag, { size: 'small', bordered: false, type: 'warning' }, () =>
            t('resources.common.top')
          )
        : null
    ]),
    h('small', { class: 'name__id' }, row.id)
  ])
}

const open = (row: LobbyRow) =>
  void router.push({ name: 'listingLobbyGoods', params: { lobbyId: row.id } })

const columns = computed<DataTableColumns<LobbyRow>>(() => [
  {
    title: t('resources.lobby.columns.name'),
    key: 'name',
    minWidth: 220,
    sorter: true,
    sortOrder: sortOrder('name'),
    render: nameCell
  },
  {
    title: t('resources.lobby.columns.online'),
    key: 'onlineCount',
    minWidth: 120,
    sorter: true,
    sortOrder: sortOrder('onlineCount')
  },
  {
    title: t('resources.lobby.columns.stock'),
    key: 'stock',
    minWidth: 120,
    render: (r) => String(r.totalCount - r.onlineCount)
  },
  {
    title: t('resources.common.actions'),
    key: 'actions',
    width: 140,
    render: (r) =>
      h(NButton, { size: 'tiny', onClick: () => open(r) }, () => t('resources.lobby.detail'))
  }
])

function onSorter(state: { columnKey: string | number; order: 'ascend' | 'descend' | false }) {
  const key =
    state.columnKey === 'name' || state.columnKey === 'onlineCount' ? state.columnKey : null
  sort.value = key && state.order ? { key, order: state.order } : null
  page.value = 1
  void rows.load()
}

const pagination = computed(() => ({
  page: page.value,
  pageSize: 10,
  itemCount: rows.data.value?.total ?? 0,
  showQuickJumper: true,
  prefix: ({ itemCount }: { itemCount?: number }) =>
    t('resources.common.total', { n: itemCount ?? 0 }),
  onUpdatePage: (p: number) => {
    page.value = p
    void rows.load()
  }
}))

// 切换账号时清掉上一个账号的列表再读取
const session = useSessionStore()
const accountKey = computed(() => session.view?.activeId ?? null)
watch(
  accountKey,
  (key) => {
    rows.reset()
    page.value = 1
    if (key) void rows.load()
  },
  { immediate: true }
)
</script>

<template>
  <PageLayout>
    <PageHeader :title="t('nav.listing')" :crumbs="[t('nav.groups.works'), t('nav.listing')]" />
    <ListingTabs :combos="tabs.combos" :persona="tabs.persona" />
    <NCard v-if="session.ready && !accountKey">
      <EmptyState :title="t('listing.signedOut.title')" :description="t('listing.signedOut.desc')">
        <template #action>
          <NButton type="primary" @click="router.push({ name: 'login' })">{{
            t('listing.signedOut.action')
          }}</NButton>
        </template>
      </EmptyState>
    </NCard>
    <NCard v-else-if="accountKey" class="nw-rise" :style="{ '--i': 0 }" content-style="padding: 0">
      <NDataTable
        remote
        :columns="columns"
        :scroll-x="tableScrollX(columns)"
        :data="[...(rows.data.value?.items ?? [])]"
        :loading="rows.loading.value"
        :row-key="(r: LobbyRow) => r.id"
        :pagination="pagination"
        size="small"
        @update:sorter="onSorter"
      />
    </NCard>
  </PageLayout>
</template>

<style scoped>
:deep(.name) {
  display: grid;
  gap: 2px;
  min-width: 0;
}

:deep(.name__main) {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

:deep(.name__text) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:deep(.name__id) {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
</style>
