<script setup lang="ts">
/** 热门搜索：每页 25 条，共 50 条；近七天趋势与搜索指数（docs/internal/platform/features/data-income.md §6.3）。 */
import { computed, h, onMounted, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { NDataTable, type DataTableColumns } from 'naive-ui'
import { Flame } from 'lucide-vue-next'
import type { RankSearchRow } from '../../../../../shared/dto/analytics'
import { hotRank, rankBadge } from '../composables/hot-cells'
import { useRequest } from '../../../composables/use-request'
import { rankApi } from '../rank-api'
import MiniTrend from './MiniTrend.vue'
import { tableScrollX } from '../../../components/base/table-width'

const { t } = useI18n()
const { run } = useRequest()
const page = ref(1)
const rows = shallowRef<RankSearchRow[]>([])
const loading = ref(false)

async function load(): Promise<void> {
  loading.value = true
  const start = (page.value - 1) * 25
  rows.value = (await run(() => rankApi.search(start))) ?? []
  loading.value = false
}

/** 搜索指数：原值乘 100 保留 1 位，为空显示 0。 */
const indexText = (v: number): string => (v ? (v * 100).toFixed(1) : '0')

const columns = computed<DataTableColumns<RankSearchRow>>(() => [
  {
    title: t('analytics.rank.columns.place'),
    key: 'rank',
    width: 72,
    align: 'center',
    render: (r) => rankBadge(r.rank, r.rank <= 3)
  },
  {
    title: t('analytics.rank.columns.keyword'),
    key: 'keyword',
    minWidth: 200,
    ellipsis: { tooltip: true },
    render: (r) => h('span', { class: 'keyword' }, r.keyword)
  },
  {
    title: t('analytics.rank.columns.hotRank'),
    key: 'lastRank',
    minWidth: 120,
    align: 'center',
    render: (r) => hotRank(r.rank, r.lastRank)
  },
  {
    title: t('analytics.rank.columns.trend'),
    key: 'days',
    minWidth: 180,
    align: 'center',
    render: (r) => h(MiniTrend, { values: r.days })
  },
  {
    title: t('analytics.rank.columns.index'),
    key: 'hotValue',
    minWidth: 130,
    align: 'right',
    render: (r) => h('span', { class: 'index' }, [h(Flame, { size: 14 }), indexText(r.hotValue)])
  }
])

const pagination = computed(() => ({
  page: page.value,
  pageSize: 25,
  itemCount: 50,
  prefix: ({ itemCount }: { itemCount?: number }) =>
    t('analytics.common.total', { n: itemCount ?? 0 }),
  onUpdatePage: (p: number) => {
    page.value = p
    void load()
  }
}))

onMounted(() => void load())
</script>

<template>
  <NDataTable
    remote
    class="search"
    :columns="columns"
    :scroll-x="tableScrollX(columns)"
    :data="rows"
    :loading="loading"
    :pagination="pagination"
    :row-key="(r: RankSearchRow) => r.rank"
    size="small"
  />
</template>

<style scoped>
.search :deep(.rank-no) {
  font-family: var(--nw-mono);
  font-variant-numeric: tabular-nums;
  color: var(--nw-text-2);
}

.search :deep(.rank-no.is-top) {
  color: var(--nw-warning);
  font-size: var(--nw-fs-md);
}

.search :deep(.keyword) {
  font-weight: 500;
}

.search :deep(.mini) {
  margin: 0 auto;
}

.search :deep(.index) {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--nw-sp-1);
  font-family: var(--nw-mono);
  font-variant-numeric: tabular-nums;
}

.search :deep(.index svg) {
  color: var(--nw-error);
}
</style>
