<script setup lang="ts">
/**
 * 组件列表：远程分页与表头排序，带试玩子行；操作列按状态显示（components.md §4.2、§3.3）。
 * 名称列带组件图标，图标按当前页的组件批量读取。
 */
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NDataTable, type DataTableSortState } from 'naive-ui'
import type {
  ListingContextView,
  ListingRowView,
  ListingSort,
  ListingSortKey
} from '../../../../../shared/dto/listing'
import type { ProjectLinkView } from '../../../../../shared/dto/projects'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useItemBriefsStore } from '../../../stores/item-briefs.store'
import { listingColumns, toTableRows, type TableRow } from '../composables/listing-columns'
import type { ActionKey } from '../../../domains/listing/actions/row-actions'
import { tableScrollX } from '../../../components/base/table-width'

const props = defineProps<{
  rows: readonly ListingRowView[]
  total: number
  page: number
  pageSize: number
  loading: boolean
  failed: boolean
  showRating: boolean
  sort: ListingSort | null
  context: ListingContextView
  /** 组件 ID → 关联的本地项目。 */
  links?: Readonly<Record<string, ProjectLinkView[]>>
}>()
const emit = defineEmits<{
  action: [key: ActionKey, row: ListingRowView]
  page: [page: number]
  sort: [sort: ListingSort | null]
}>()
const { t } = useI18n()
const briefs = useItemBriefsStore()

watch(
  () => props.rows.map((r) => r.id),
  (ids) => void briefs.ensure(ids),
  { immediate: true }
)

const columns = computed(() =>
  listingColumns({
    t: (key, values) => (values ? t(key, values) : t(key)),
    context: props.context,
    showRating: props.showRating,
    sort: props.sort,
    iconOf: (id) => briefs.briefs.get(id)?.iconUrl ?? '',
    linksOf: (id) => props.links?.[id] ?? [],
    onAction: (key, row) => emit('action', key, row)
  })
)
const data = computed(() => toTableRows(props.rows))

const pagination = computed(() => ({
  page: props.page,
  pageSize: props.pageSize,
  itemCount: props.total,
  showQuickJumper: true,
  prefix: ({ itemCount }: { itemCount?: number }) => t('listing.total', { n: itemCount ?? 0 }),
  onUpdatePage: (page: number) => emit('page', page)
}))

function onSorter(state: DataTableSortState | null): void {
  if (!state || state.order === false) return emit('sort', null)
  emit('sort', {
    key: state.columnKey as ListingSortKey,
    order: state.order === 'ascend' ? 'asc' : 'desc'
  })
}
</script>

<template>
  <NDataTable
    remote
    class="listing-table"
    :columns="columns"
    :scroll-x="tableScrollX(columns)"
    :data="data"
    :loading="loading"
    :row-key="(r: TableRow) => r.key"
    :pagination="pagination"
    :indent="24"
    size="small"
    @update:sorter="onSorter"
  >
    <template #empty>
      <EmptyState :title="t(failed ? 'listing.loadFailed' : 'listing.empty')" />
    </template>
  </NDataTable>
</template>

<style scoped>
/* 树形表格在名称前放展开按钮或占位，名称单元格保持行内，和它们排在同一行 */
.listing-table :deep(.name-cell) {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-3);
  max-width: calc(100% - 28px);
  min-width: 0;
  vertical-align: middle;
}

.listing-table :deep(.name-cell__text) {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.listing-table :deep(.name-cell__title) {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
  min-width: 0;
}

.listing-table :deep(.name-cell__name) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.listing-table :deep(.name-cell__id),
.listing-table :deep(.cell-time) {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  font-variant-numeric: tabular-nums;
}

.listing-table :deep(.cell-time) {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.listing-table :deep(.status-dot) {
  display: block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.listing-table :deep(.status-plain) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
  white-space: nowrap;
}
</style>
