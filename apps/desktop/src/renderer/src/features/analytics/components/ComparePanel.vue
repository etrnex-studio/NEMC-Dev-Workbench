<script setup lang="ts">
/** 数据跟踪与愿望单：指标图表（含对比、Top10、每日汇总、扇形图）与明细表（docs/internal/platform/features/data-income.md §4.1、§4.5）。 */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, NSpin, useMessage, type DataTableColumns } from 'naive-ui'
import type {
  AnalyticsDayRow,
  AnalyticsDaySum,
  AnalyticsMetric
} from '../../../../../shared/dto/analytics'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useRequest } from '../../../composables/use-request'
import type { ChartSource } from '../composables/chart-source'
import { datesIn, lastDays } from '../composables/dates'
import { RANGE_RULES, dailyMinDate, hasDaily, hasTop } from '../../../../../shared/analytics-rules'
import { DAILY_ID, DAILY_TONE, toneAt } from '../composables/metrics'
import type { SelectedItem } from '../composables/metrics'
import { useLocalPager } from '../composables/table'
import { dailySeries, lineSeries, pieSlices, withNames } from '../composables/track-series'
import { lastDaysShortcut, useDateRange } from '../composables/use-date-range'
import { useExport } from '../composables/use-export'
import { storedIds, usePrefs } from '../composables/use-prefs'
import CompareBar from './CompareBar.vue'
import CompareDialog from './CompareDialog.vue'
import MetricChart from './MetricChart.vue'
import DateRangeBar from './DateRangeBar.vue'

const props = defineProps<{ source: ChartSource; columns: DataTableColumns<AnalyticsDayRow> }>()
const { t } = useI18n()
const message = useMessage()
const { run } = useRequest()
const { exporting, exportCsv } = useExport()
const prefs = usePrefs<{ items: string[]; metric: AnalyticsMetric }>(props.source.scope)
const pager = useLocalPager()

const metric = ref<AnalyticsMetric>(props.source.metrics[0] ?? 'buys')
const items = ref<SelectedItem[]>([])
const rows = shallowRef<AnalyticsDayRow[]>([])
const sums = shallowRef<AnalyticsDaySum[] | null>(null)
const hasItems = ref<boolean | null>(null)
const loading = ref(false)
const ready = ref(false)
const focus = ref<string | null>(null)
const pie = ref(false)
const picking = ref(false)
const dates = useDateRange({
  shortcuts: [7, 30, 90, 180].map(lastDaysShortcut),
  initial: () => lastDays(7),
  maxDays: RANGE_RULES.track.maxDays,
  minDate: () => dailyMinDate(metric.value)
})
const { value: dateValue, range, shortcuts } = dates

/** 开发者账号没有对比区：按明细中出现的账号画线。 */
const shown = computed<SelectedItem[]>(() => {
  if (props.source.selectable) return items.value
  const seen = new Map(rows.value.map((r) => [r.itemId, r.itemName]))
  return [...seen].map(([id, name]) => ({ id, name }))
})
const ids = computed(() => items.value.map((i) => i.id))

async function load(): Promise<void> {
  const current = range.value
  if (!current || (props.source.selectable && ids.value.length === 0)) {
    rows.value = []
    return
  }
  loading.value = true
  try {
    const [fetched] = await Promise.all([
      run(() => props.source.fetch(current, ids.value)),
      sums.value ? loadDaily() : Promise.resolve()
    ])
    rows.value = fetched ?? []
    items.value = withNames(items.value, rows.value)
    pager.reset()
  } finally {
    loading.value = false
  }
}

/** “日汇总”系列：失败时保留原来的数据。 */
async function loadDaily(): Promise<void> {
  const current = range.value
  const daily = props.source.daily
  if (!current || !daily) return
  sums.value = (await run(() => daily(current))) ?? sums.value
}

async function toggleDaily(): Promise<void> {
  if (sums.value) {
    sums.value = null
    return
  }
  if (items.value.length === 0) {
    message.warning(t('analytics.compare.needItems'))
    return
  }
  await loadDaily()
}

/** 换成当前指标的 Top10 并重新取数；名单与已选相同时也刷新，平台没有返回时保留原来的选择。 */
async function applyTop(): Promise<void> {
  const top = props.source.top
  if (!top) return
  const found = await run(() => top(metric.value))
  if (!found) return
  if (found.length === 0) {
    message.warning(t('analytics.compare.topEmpty'))
    return
  }
  const before = ids.value.join(',')
  items.value = found.slice(0, 10)
  focus.value = null
  if (ids.value.join(',') === before) await load()
  message.success(t('analytics.compare.topApplied', { n: items.value.length }))
}

function remove(id: string): void {
  if (id === DAILY_ID) sums.value = null
  else items.value = items.value.filter((i) => i.id !== id)
  if (focus.value === id) focus.value = null
}

async function init(): Promise<void> {
  const saved = prefs.load()
  if (saved.metric && props.source.metrics.includes(saved.metric)) metric.value = saved.metric
  if (props.source.probe) hasItems.value = (await run(props.source.probe)) ?? true
  if (props.source.selectable && hasItems.value !== false) {
    const stored = storedIds(saved.items)
    const defaults = stored.length
      ? []
      : ((await run(() => props.source.defaults(metric.value))) ?? [])
    items.value = stored.length ? stored.map((id) => ({ id, name: '' })) : defaults.slice(0, 10)
    if (!props.source.probe) hasItems.value = items.value.length > 0
  }
  await load()
  ready.value = true
}

const chips = computed(() => [
  ...(sums.value ? [{ id: DAILY_ID, name: t('analytics.track.daily'), tone: DAILY_TONE }] : []),
  ...items.value.map((item, i) => ({ ...item, tone: toneAt(i) }))
])

const chartDates = computed(() => (range.value ? datesIn(range.value) : []))
const series = computed(() => {
  const view = { metric: metric.value, dates: chartDates.value }
  const lines = lineSeries(rows.value, shown.value, view).map((s, i) => ({
    id: shown.value[i]?.id ?? '',
    s
  }))
  const daily = sums.value
    ? [{ id: DAILY_ID, s: dailySeries(sums.value, t('analytics.track.daily'), view) }]
    : []
  return [...daily, ...lines]
    .filter((e) => focus.value === null || e.id === focus.value)
    .map((e) => e.s)
})
const slices = computed(() => pieSlices(rows.value, shown.value, metric.value))
const usePie = computed(() => pie.value && props.source.pie && !sums.value)

function exportData(): void {
  if (range.value) void exportCsv(props.source.exportRequest(range.value, ids.value))
}

watch(
  () => ids.value.join(','),
  () => {
    if (!ready.value) return
    prefs.save({ items: ids.value, metric: metric.value })
    void load()
  }
)
watch(range, () => ready.value && void load())
watch(metric, (m) => {
  prefs.save({ items: ids.value, metric: m })
  dates.recheck()
  if (!hasDaily(m)) sums.value = null
})

onMounted(() => void init())
</script>

<template>
  <div class="panel">
    <NCard :title="t(source.titles.stats)" size="small">
      <EmptyState
        v-if="hasItems === false"
        :title="t('analytics.track.emptyTitle')"
        :description="t('analytics.track.emptyDesc')"
        :items="[t('analytics.track.emptyHint')]"
      />
      <div v-else class="panel__stats">
        <div class="panel__head">
          <DateRangeBar :value="dateValue" :shortcuts="shortcuts" @update="dates.update" />
          <NButton v-if="source.pie && !sums" size="small" secondary @click="pie = !pie">{{
            t(pie ? 'analytics.track.line' : 'analytics.track.pie')
          }}</NButton>
        </div>
        <CompareBar
          v-if="source.selectable"
          :items="chips"
          :focus="focus"
          :label="t('analytics.compare.label')"
          :add-label="t('analytics.compare.add')"
          :show-top="!!source.top && hasTop(metric)"
          :show-daily="!!source.daily && hasDaily(metric) && !usePie"
          :daily-active="!!sums"
          @top="applyTop"
          @daily="toggleDaily"
          @add="picking = true"
          @remove="remove"
          @focus="(id) => (focus = focus === id ? null : id)"
        />
        <p v-if="source.selectable && items.length === 0" class="panel__hint">
          {{ t('analytics.compare.emptyHint') }}
        </p>
        <NSpin :show="loading">
          <MetricChart
            v-model:metric="metric"
            :metrics="source.metrics"
            :labels="chartDates"
            :series="series"
            :slices="slices"
            :pie="usePie"
          />
        </NSpin>
      </div>
    </NCard>
    <NCard :title="t(source.titles.detail)" size="small">
      <template #header-extra>
        <NButton
          size="small"
          :loading="exporting"
          :secondary="rows.length > 0"
          :tertiary="rows.length === 0"
          @click="exportData"
          >{{ t('analytics.common.export') }}</NButton
        >
      </template>
      <NDataTable
        :columns="columns"
        :data="rows"
        :loading="loading"
        :pagination="pager.pagination.value"
        :scroll-x="1100"
        size="small"
      />
    </NCard>
    <CompareDialog
      :show="picking"
      :tab="source.pickTab"
      :initial="items"
      :limit="10"
      source="recent"
      @close="picking = false"
      @confirm="(next) => ((items = next), (picking = false))"
    />
  </div>
</template>

<style scoped>
.panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-4);
}

.panel__stats {
  display: grid;
  gap: var(--nw-sp-3);
}

.panel__hint {
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.panel__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}
</style>
