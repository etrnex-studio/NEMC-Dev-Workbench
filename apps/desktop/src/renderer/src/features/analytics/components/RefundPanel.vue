<script setup lang="ts">
/** 退款分析：按资源与日期列出退款原因与占比；不选资源时查询全部（docs/internal/platform/features/data-income.md §4.6）。 */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, type DataTableColumns } from 'naive-ui'
import type { AnalyticsRefundRow } from '../../../../../shared/dto/analytics'
import { useRequest } from '../../../composables/use-request'
import { analyticsApi } from '../analytics-api'
import { lastDays } from '../composables/dates'
import { RANGE_RULES } from '../../../../../shared/analytics-rules'
import { percentText, toneAt, type SelectedItem } from '../composables/metrics'
import { column, useLocalPager } from '../composables/table'
import { lastDaysShortcut, useDateRange } from '../composables/use-date-range'
import { useExport } from '../composables/use-export'
import { storedIds, usePrefs } from '../composables/use-prefs'
import CompareBar from './CompareBar.vue'
import CompareDialog from './CompareDialog.vue'
import DateRangeBar from './DateRangeBar.vue'

const { t } = useI18n()
const { run } = useRequest()
const { exporting, exportCsv } = useExport()
const prefs = usePrefs<{ items: string[] }>('refund')
const pager = useLocalPager()
const rows = shallowRef<AnalyticsRefundRow[]>([])
const items = ref<SelectedItem[]>(storedIds(prefs.load().items).map((id) => ({ id, name: '' })))
const loading = ref(false)
const picking = ref(false)
const dates = useDateRange({
  shortcuts: [7, 30, 90, 180].map(lastDaysShortcut),
  initial: () => lastDays(7),
  maxDays: RANGE_RULES.refunds.maxDays
})
const { value: dateValue, range, shortcuts } = dates
const ids = computed(() => items.value.map((i) => i.id))
const chips = computed(() => items.value.map((item, i) => ({ ...item, tone: toneAt(i) })))

const columns = computed<DataTableColumns<AnalyticsRefundRow>>(() => {
  const c = (key: string): string => t(`analytics.columns.${key}`)
  return [
    column(c('date'), (r) => r.date),
    column(c('itemId'), (r) => r.itemId),
    column(c('itemName'), (r) => r.itemName, { width: 140 }),
    column(c('uploadTime'), (r) => r.uploadTime, { width: 150 }),
    column(c('refunds'), (r) => r.refunds),
    column(c('reason'), (r) => r.reason, { width: 120 }),
    column(c('reasonCount'), (r) => r.reasonCount),
    column(c('reasonRate'), (r) => r.reasonRate, { render: (r) => percentText(r.reasonRate) })
  ]
})

async function load(): Promise<void> {
  const current = range.value
  if (!current) return
  loading.value = true
  try {
    rows.value =
      (await run(() => analyticsApi.refunds({ range: current, itemIds: ids.value }))) ?? []
    const names = new Map(rows.value.map((r) => [r.itemId, r.itemName]))
    items.value = items.value.map((i) => (i.name ? i : { ...i, name: names.get(i.id) ?? '' }))
    pager.reset()
  } finally {
    loading.value = false
  }
}

function exportData(): void {
  if (range.value) void exportCsv({ page: 'refunds', range: range.value, itemIds: ids.value })
}

watch(
  () => ids.value.join(','),
  () => {
    prefs.save({ items: ids.value })
    void load()
  }
)
watch(range, () => void load())
onMounted(() => void load())
</script>

<template>
  <NCard :title="t('analytics.track.detailTitle')" size="small">
    <template #header-extra>
      <NButton size="small" secondary :loading="exporting" @click="exportData">{{
        t('analytics.common.export')
      }}</NButton>
    </template>
    <div class="refund">
      <DateRangeBar :value="dateValue" :shortcuts="shortcuts" @update="dates.update" />
      <CompareBar
        :items="chips"
        :focus="null"
        :label="t('analytics.compare.query')"
        :add-label="t('analytics.compare.addResource')"
        @add="picking = true"
        @remove="(id) => (items = items.filter((i) => i.id !== id))"
      />
      <NDataTable
        :columns="columns"
        :data="rows"
        :loading="loading"
        :pagination="pager.pagination.value"
        :scroll-x="1100"
        size="small"
      />
    </div>
    <CompareDialog
      :show="picking"
      tab="pe"
      :initial="items"
      :limit="10"
      source="recent"
      @close="picking = false"
      @confirm="(next) => ((items = next), (picking = false))"
    />
  </NCard>
</template>

<style scoped>
.refund {
  display: grid;
  gap: var(--nw-sp-3);
}
</style>
