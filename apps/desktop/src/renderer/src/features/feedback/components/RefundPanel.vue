<script setup lang="ts">
/** 退款备注导出（docs/internal/platform/features/feedback-messages.md §4.4）；进入即加载，不必先点搜索。 */
import { computed, h, onMounted, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NDatePicker, NInput, NSelect, type DataTableColumns } from 'naive-ui'
import {
  REFUND_REASONS,
  type RefundRecord,
  type RefundRecordQuery
} from '../../../../../shared/dto/community'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useRequest } from '../../../composables/use-request'
import { itemCell } from '../composables/use-feedback-columns'
import { tableScrollX } from '../../../components/base/table-width'
import { PAGE_SIZE, usePagedList } from '../composables/use-paged-list'
import { useRowSelection } from '../composables/use-row-selection'
import type { DetailModel } from '../detail-model'
import { feedbackApi } from '../feedback-api'
import { toDateRange } from '../feedback-format'
import DetailSide from './DetailSide.vue'
import SideSplit from './SideSplit.vue'

const { t } = useI18n()
const { run } = useRequest()

const filters = reactive({
  keyword: '',
  platform: null as 'pe' | 'pc' | null,
  reason: null as string | null,
  range: null as [number, number] | null
})

const query = (start: number, span: number): RefundRecordQuery => ({
  start,
  span,
  keyword: filters.keyword,
  platform: filters.platform,
  reason: filters.reason,
  dateRange: toDateRange(filters.range)
})
const list = usePagedList((start, span) => feedbackApi.refunds(query(start, span)))
// 退款行没有编号，用页内序号作为行键
type Row = RefundRecord & { readonly index: number }
const rows = computed<Row[]>(() => list.rows.value.map((r, index) => ({ ...r, index })))
const rowKey = (r: Row): string => `${r.index}:${r.itemId}:${r.refundDate}`
const selection = useRowSelection(rows, rowKey, ['itemName', 'refundDate', 'reason'])

const platformOptions = [
  { value: 'pe', label: 'PE' },
  { value: 'pc', label: 'PC' }
]
const reasonOptions = computed(() =>
  REFUND_REASONS.map((r) => ({ value: r.value, label: t(`community.refund.reasons.${r.key}`) }))
)

/** 原因是平台原文；能对上筛选项时显示本地化文本。 */
function reasonText(value: string): string {
  const known = REFUND_REASONS.find((r) => r.value === value)
  return known ? t(`community.refund.reasons.${known.key}`) : value || '-'
}

const columns = computed<DataTableColumns<Row>>(() => [
  {
    title: t('community.refund.columns.item'),
    key: 'itemName',
    minWidth: 200,
    render: (r) => itemCell(r.itemName, r.itemId)
  },
  {
    title: t('community.refund.columns.platform'),
    key: 'platform',
    width: 90,
    render: (r) => r.platform.toUpperCase() || '-'
  },
  { title: t('community.refund.columns.date'), key: 'refundDate', width: 120 },
  {
    title: t('community.refund.columns.reason'),
    key: 'reason',
    minWidth: 200,
    ellipsis: { tooltip: true },
    render: (r) => reasonText(r.reason)
  },
  {
    title: t('community.refund.columns.remarks'),
    key: 'remarks',
    minWidth: 200,
    ellipsis: { tooltip: true },
    render: (r) => r.remarks || h('span', { class: 'muted' }, '-')
  },
  {
    title: t('community.refund.columns.nickname'),
    key: 'nickname',
    width: 120,
    ellipsis: { tooltip: true }
  }
])

/** 侧栏：退款玩家、日期、平台与原因、备注全文（只读）。 */
function detailOf(row: Row): DetailModel {
  return {
    key: rowKey(row),
    title: row.itemName || row.itemId,
    author: row.nickname,
    authorNote: '',
    time: row.refundDate,
    stars: null,
    chips: [row.platform.toUpperCase(), reasonText(row.reason)].filter(Boolean),
    content: row.remarks,
    images: [],
    fields: [{ label: t('community.refund.columns.itemId'), value: row.itemId }],
    replies: [],
    actions: [],
    reply: null
  }
}

const detail = computed(() => (selection.current.value ? detailOf(selection.current.value) : null))

const shownColumns = computed(() => selection.columnsFor(columns.value))

function exportAll(): void {
  void run(
    () => feedbackApi.exportList({ kind: 'refund', query: query(0, PAGE_SIZE) }),
    t('community.common.exported')
  )
}

onMounted(list.search)
</script>

<template>
  <div class="panel">
    <div class="panel__filters nw-rise">
      <NInput
        v-model:value="filters.keyword"
        size="small"
        clearable
        class="panel__keyword"
        :placeholder="t('community.feedback.keyword')"
        @keyup.enter="list.search"
        @clear="list.search"
      />
      <NSelect
        v-model:value="filters.platform"
        clearable
        size="small"
        class="panel__narrow"
        :options="platformOptions"
        :placeholder="t('community.refund.platformAll')"
        @update:value="list.search"
      />
      <NSelect
        v-model:value="filters.reason"
        clearable
        size="small"
        class="panel__wide"
        :options="reasonOptions"
        :placeholder="t('community.refund.reasonAll')"
        @update:value="list.search"
      />
      <NDatePicker
        v-model:value="filters.range"
        type="daterange"
        clearable
        size="small"
        @update:value="list.search"
      />
      <NButton size="small" type="primary" @click="list.search">{{
        t('community.common.search')
      }}</NButton>
      <span class="panel__spacer" />
      <NButton size="small" @click="exportAll">{{ t('community.refund.exportAll') }}</NButton>
    </div>
    <SideSplit :open="detail !== null" :content-key="selection.key.value">
      <NDataTable
        remote
        size="small"
        :columns="shownColumns"
        :scroll-x="tableScrollX(shownColumns)"
        :data="rows"
        :loading="list.loading.value"
        :row-key="(r: Row) => r.index"
        :row-props="selection.rowProps"
        :pagination="list.pagination.value"
      >
        <template #empty>
          <EmptyState :title="t('community.refund.empty')" />
        </template>
      </NDataTable>
      <template #side>
        <DetailSide v-if="detail" :detail="detail" @close="selection.close" />
      </template>
    </SideSplit>
  </div>
</template>

<style scoped src="./panel.css"></style>
