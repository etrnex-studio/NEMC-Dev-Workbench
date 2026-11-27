<script setup lang="ts">
/** 数据汇总：所选日期内按资源合计（docs/internal/platform/features/data-income.md §4.3）。 */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, useMessage, type DataTableColumns } from 'naive-ui'
import type { AnalyticsSummaryRow } from '../../../../../shared/dto/analytics'
import { useRequest } from '../../../composables/use-request'
import { analyticsApi } from '../analytics-api'
import { lastDays } from '../composables/dates'
import { RANGE_RULES } from '../../../../../shared/analytics-rules'
import { column, useLocalPager } from '../composables/table'
import { lastDaysShortcut, useDateRange } from '../composables/use-date-range'
import { useExport } from '../composables/use-export'
import DateRangeBar from './DateRangeBar.vue'

const { t } = useI18n()
const message = useMessage()
const { run } = useRequest()
const { exporting, exportCsv } = useExport()
const pager = useLocalPager()
const rows = shallowRef<AnalyticsSummaryRow[]>([])
const loading = ref(false)
const dates = useDateRange({
  shortcuts: [
    { label: ['analytics.range.yesterday'], value: () => lastDays(1) },
    ...[3, 7, 14, 30].map(lastDaysShortcut)
  ],
  initial: () => lastDays(1),
  maxDays: RANGE_RULES.summary.maxDays,
  minDate: () => RANGE_RULES.summary.minDate
})
const { value: dateValue, range, shortcuts } = dates

const columns = computed<DataTableColumns<AnalyticsSummaryRow>>(() => {
  const c = (key: string): string => t(`analytics.columns.${key}`)
  const span = range.value ? `${range.value.from}${t('analytics.common.to')}${range.value.to}` : ''
  return [
    column(c('date'), () => span, { sortable: false, width: 200 }),
    column(c('itemId'), (r) => r.itemId),
    column(c('itemName'), (r) => r.itemName, { width: 140 }),
    column(c('uploadTime'), (r) => r.uploadTime, { width: 150 }),
    column(c('buys'), (r) => r.buys),
    column(c('downloads'), (r) => r.downloads),
    column(c('diamonds'), (r) => r.diamonds),
    column(c('points'), (r) => r.points)
  ]
})

async function load(): Promise<void> {
  const current = range.value
  if (!current) return
  loading.value = true
  try {
    const result = await run(() => analyticsApi.summary(current))
    rows.value = result ?? []
    pager.reset()
    if (result?.length === 0) message.warning(t('analytics.summary.noData'))
  } finally {
    loading.value = false
  }
}

function exportData(): void {
  if (range.value) void exportCsv({ page: 'summary', range: range.value })
}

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
    <div class="summary">
      <DateRangeBar :value="dateValue" :shortcuts="shortcuts" separator @update="dates.update" />
      <NDataTable
        :columns="columns"
        :data="rows"
        :loading="loading"
        :pagination="pager.pagination.value"
        :scroll-x="1000"
        size="small"
      />
    </div>
  </NCard>
</template>

<style scoped>
.summary {
  display: grid;
  gap: var(--nw-sp-3);
}
</style>
