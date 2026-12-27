<script setup lang="ts">
/** 手游热门飙升：每页 10 条，最多 50 条（docs/internal/platform/features/data-income.md §6.2）。 */
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { NDataTable, type DataTableColumns } from 'naive-ui'
import type { RankCategory, RankHotRow } from '../../../../../shared/dto/analytics'
import { tableScrollX } from '../../../components/base/table-width'
import { daysSince } from '../composables/rank-format'
import { hotRank, moduleCell, rankBadge, ratingCell, twoLine } from '../composables/hot-cells'
import type { RankCache } from '../composables/use-rank-cache'
import { rankApi } from '../rank-api'

const props = defineProps<{
  category: RankCategory
  cache: RankCache
  typeNames: Readonly<Record<number, string>>
}>()
const { t } = useI18n()
const page = ref(1)
const rows = shallowRef<RankHotRow[]>([])
const total = ref(0)
const loading = ref(false)

async function load(): Promise<void> {
  loading.value = true
  const start = (page.value - 1) * 10
  const key = `hot-${props.category}-${start}`
  const result = await props.cache(key, () => rankApi.hot(props.category, start))
  loading.value = false
  rows.value = [...(result?.items ?? [])]
  total.value = Math.min(result?.total ?? 0, 50)
}

const typeName = (r: RankHotRow): string => {
  const raw = props.typeNames[r.typeCode] ?? t(`analytics.rank.categories.${props.category}`)
  return raw.toLowerCase() === 'addon' || raw.toLowerCase() === 'add_ons'
    ? t('listing.types.addon')
    : raw
}
const none = (): string => t('analytics.rank.none')

const columns = computed<DataTableColumns<RankHotRow>>(() => [
  {
    title: t('analytics.rank.columns.place'),
    key: 'rank',
    width: 72,
    align: 'center',
    render: (r) => rankBadge(r.rank, r.rank <= 3)
  },
  {
    title: t('analytics.rank.columns.module'),
    key: 'name',
    minWidth: 260,
    render: (r) => moduleCell(r, { t, typeName: typeName(r) })
  },
  {
    title: t('analytics.rank.columns.hotRank'),
    key: 'lastRank',
    width: 100,
    align: 'center',
    render: (r) => hotRank(r.rank, r.lastRank)
  },
  {
    title: t('analytics.rank.columns.playtime'),
    key: 'playtime',
    minWidth: 170,
    render: (r) =>
      twoLine(
        t('analytics.rank.minutes', { n: r.playtime ?? none() }),
        t('analytics.rank.typeAvg', { n: Math.round(r.typePlaytime) })
      )
  },
  {
    title: t('analytics.rank.columns.rating'),
    key: 'rating',
    minWidth: 150,
    render: (r) => ratingCell(r, t)
  },
  {
    title: t('analytics.rank.columns.updated'),
    key: 'updatedAt',
    minWidth: 150,
    render: (r) =>
      twoLine(
        r.updatedAt ?? none(),
        r.updatedAt ? t('analytics.rank.sinceUpdate', { n: daysSince(r.updatedAt) }) : ''
      )
  }
])

const pagination = computed(() => ({
  page: page.value,
  pageSize: 10,
  itemCount: total.value,
  showQuickJumper: true,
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
    class="rank-table"
    :columns="columns"
    :data="rows"
    :loading="loading"
    :pagination="pagination"
    :row-key="(r: RankHotRow) => r.rank"
    :scroll-x="tableScrollX(columns)"
    size="small"
  />
</template>

<style scoped>
.rank-table :deep(.cell__main) {
  font-family: var(--nw-mono);
}

.rank-table :deep(.cell__sub) {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.rank-table :deep(.rank-no) {
  font-family: var(--nw-mono);
  color: var(--nw-text-2);
}

.rank-table :deep(.rank-no.is-top) {
  color: var(--nw-warning);
  font-size: var(--nw-fs-md);
}

.rank-table :deep(.mod) {
  display: flex;
  gap: var(--nw-sp-3);
}

.rank-table :deep(.mod__icon) {
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  overflow: hidden;
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-strong);
  color: var(--nw-text-3);
}

.rank-table :deep(.mod__icon img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.rank-table :deep(.mod__body) {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.rank-table :deep(.mod__name) {
  font-weight: 600;
}

.rank-table :deep(.mod__tags) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-1);
}

.rank-table :deep(.mod__type) {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-1);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
}

.rank-table :deep(.mod__type i) {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--nw-primary);
}

.rank-table :deep(.rating) {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.rank-table :deep(.rating svg) {
  color: var(--nw-warning);
}
</style>
