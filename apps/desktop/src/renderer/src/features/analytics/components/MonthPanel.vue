<script setup lang="ts">
/** 月度周期汇总：模组、广告、联机大厅商品三种列（docs/internal/platform/features/data-income.md §4.4）。 */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, type DataTableColumns } from 'naive-ui'
import type { AnalyticsMonthRow, AnalyticsTab } from '../../../../../shared/dto/analytics'
import { useRequest } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { analyticsApi } from '../analytics-api'
import { dayStart, monthsFromToday, thisMonth, type PickerRange } from '../composables/dates'
import { RANGE_RULES } from '../../../../../shared/analytics-rules'
import { column, useLocalPager } from '../composables/table'
import { useDateRange } from '../composables/use-date-range'
import { useExport } from '../composables/use-export'
import DateRangeBar from './DateRangeBar.vue'

const props = defineProps<{ tab: AnalyticsTab }>()
const { t } = useI18n()
const { run } = useRequest()
const { exporting, exportCsv } = useExport()
const pager = useLocalPager()
const rows = shallowRef<AnalyticsMonthRow[]>([])
const loading = ref(false)

const recent = (n: number): PickerRange => [monthsFromToday(-n), dayStart(-1)]
const dates = useDateRange({
  shortcuts: [
    { label: ['analytics.range.thisMonth'], value: thisMonth },
    { label: ['analytics.range.months3'], value: () => recent(3) },
    { label: ['analytics.range.months6'], value: () => recent(6) },
    { label: ['analytics.range.months12'], value: () => recent(12) }
  ],
  initial: thisMonth,
  maxMonths: RANGE_RULES.months.maxMonths,
  months: true,
  minDate: () => RANGE_RULES.months.minDate
})
const { value: dateValue, range, shortcuts } = dates
const referenceDate = (): string => formatDate(monthsFromToday(-1))

type Columns = DataTableColumns<AnalyticsMonthRow>

const columns = computed<Columns>(() => {
  const c = (key: string): string => t(`analytics.columns.${key}`)
  const pending = (r: AnalyticsMonthRow, v: number): string =>
    r.advCpm === 0 ? c('notCalculated') : String(v)
  const head = (id: string, name: string): Columns => [
    column(c('month'), (r) => r.month),
    column(c(id), (r) => r.itemId),
    column(c(name), (r) => r.itemName, { width: 140 })
  ]
  const byTab: Partial<Record<AnalyticsTab, () => Columns>> = {
    pe: () => [
      ...head('itemId', 'itemName'),
      column(c('uploadTime'), (r) => r.uploadTime, { width: 150 }),
      column(c('totalDiamonds'), (r) => r.totalDiamonds, { sortable: false }),
      column(c('sharableFlow'), (r) => r.sharableFlow, { sortable: false }),
      column(c('developerShare'), (r) => r.developerShare, { sortable: false }),
      column(c('downloads'), (r) => r.downloads),
      column(c('avgDau'), (r) => r.avgDau),
      column(c('avgDayBuys'), (r) => r.avgDayBuys),
      column(c('mau'), (r) => r.mau)
    ],
    adv: () => [
      ...head('itemId', 'itemName'),
      column(c('advStart'), (r) => r.advStart.slice(0, 10)),
      column(c('advEnd'), (r) => r.advEnd.slice(0, 10)),
      column(c('buys'), (r) => r.buys),
      column(c('monthShows'), (r) => r.shows),
      column(c('advCpm'), (r) => r.advCpm, { render: (r) => pending(r, r.advCpm) }),
      column(c('advIncome'), (r) => r.advIncome, { render: (r) => pending(r, r.advIncome) })
    ],
    lobby: () => [...head('goodsId', 'goodsName'), column(c('avgDayBuys'), (r) => r.avgDayBuys)]
  }
  return byTab[props.tab]?.() ?? []
})

async function load(): Promise<void> {
  const current = range.value
  if (!current) return
  loading.value = true
  try {
    rows.value = (await run(() => analyticsApi.months(props.tab, current, referenceDate()))) ?? []
    pager.reset()
  } finally {
    loading.value = false
  }
}

function exportData(): void {
  if (!range.value) return
  void exportCsv({ page: 'months', tab: props.tab, range: range.value, date: referenceDate() })
}

watch(range, () => void load())
onMounted(() => void load())
</script>

<template>
  <NCard :title="t('analytics.track.detailTitle')" size="small">
    <template #header-extra>
      <NButton
        size="small"
        secondary
        :disabled="rows.length === 0"
        :loading="exporting"
        @click="exportData"
        >{{ t('analytics.common.export') }}</NButton
      >
    </template>
    <div class="months">
      <DateRangeBar :value="dateValue" :shortcuts="shortcuts" months @update="dates.update" />
      <NDataTable
        :columns="columns"
        :data="rows"
        :loading="loading"
        :pagination="pager.pagination.value"
        :scroll-x="1200"
        size="small"
      />
    </div>
  </NCard>
</template>

<style scoped>
.months {
  display: grid;
  gap: var(--nw-sp-3);
}
</style>
