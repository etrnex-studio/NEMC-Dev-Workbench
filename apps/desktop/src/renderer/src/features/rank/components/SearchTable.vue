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
import RankChange from './RankChange.vue'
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
    width: 120,
    render: (r) =>
      h('span', { class: 'place' }, [
        rankBadge(r.rank, r.rank < 3),
        h(RankChange, { trend: r.trend, n: r.rankChange })
      ])
  },
  { title: t('analytics.rank.columns.keyword'), key: 'keyword', minWidth: 160 },
  {
    title: t('analytics.rank.columns.hotRank'),
    key: 'lastRank',
    width: 100,
    render: (r) => hotRank(r.rank, r.lastRank)
  },
  {
    title: t('analytics.rank.columns.trend'),
    key: 'days',
    width: 160,
    render: (r) => h(MiniTrend, { values: r.days })
  },
  {
    title: t('analytics.rank.columns.index'),
    key: 'hotValue',
    width: 120,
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
.search :deep(.place) {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.search :deep(.rank-no) {
  min-width: 24px;
  font-family: var(--nw-mono);
  color: var(--nw-text-2);
}

.search :deep(.rank-no.is-top) {
  color: var(--nw-warning);
  font-size: var(--nw-fs-md);
}

.search :deep(.index) {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-1);
  font-family: var(--nw-mono);
}

.search :deep(.index svg) {
  color: var(--nw-error);
}
</style>
