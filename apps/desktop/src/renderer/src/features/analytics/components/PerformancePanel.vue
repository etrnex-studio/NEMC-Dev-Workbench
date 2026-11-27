<script setup lang="ts">
/** 性能分析：单模组卡顿明细或多模组性能对比（docs/internal/platform/features/data-income.md §4.7）。 */
import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NDataTable, NTab, NTabs, NTooltip, type DataTableColumns } from 'naive-ui'
import type { AnalyticsPerfRow, AnalyticsPerfSummary } from '../../../../../shared/dto/analytics'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useRequest } from '../../../composables/use-request'
import { analyticsApi } from '../analytics-api'
import { dayStart, lastDays } from '../composables/dates'
import { RANGE_RULES } from '../../../../../shared/analytics-rules'
import { toneAt, type SelectedItem } from '../composables/metrics'
import { column } from '../composables/table'
import { lastDaysShortcut, useDateRange } from '../composables/use-date-range'
import CompareBar from './CompareBar.vue'
import CompareDialog from './CompareDialog.vue'
import DateRangeBar from './DateRangeBar.vue'

type Mode = 'single' | 'multi'

const { t } = useI18n()
const { run } = useRequest()
const mode = ref<Mode>('single')
const items = ref<SelectedItem[]>([])
const detail = shallowRef<AnalyticsPerfRow[]>([])
const summary = shallowRef<AnalyticsPerfSummary[]>([])
const loading = ref(false)
const picking = ref(false)
const dates = useDateRange({
  shortcuts: [3, 7].map(lastDaysShortcut),
  initial: () => lastDays(7)
})
const { value: dateValue, range, shortcuts } = dates
/** 只能选择今天前 8 天到昨天。 */
const selectable: [number, number] = [dayStart(-RANGE_RULES.performance.pastDays), dayStart(-1)]
const MODES: readonly Mode[] = ['single', 'multi']
const chips = computed(() => items.value.map((item, i) => ({ ...item, tone: toneAt(i) })))
const hasData = computed(() =>
  mode.value === 'single' ? detail.value.length > 0 : summary.value.length > 0
)

/** 标题中的日期把第一个横线换成点，与网页端一致。 */
const title = computed(() => {
  if (!range.value) return ''
  const from = range.value.from.replace('-', '.')
  const to = range.value.to.replace('-', '.')
  return mode.value === 'single'
    ? t('analytics.perf.singleTitle', { from, to, id: items.value[0]?.id ?? '' })
    : t('analytics.perf.multiTitle', { from, to })
})

const p = (key: string): string => t(`analytics.perf.columns.${key}`)
const detailColumns = computed<DataTableColumns<AnalyticsPerfRow>>(() => [
  column(p('date'), (r) => r.date),
  column(p('fps'), (r) => r.fps, { hint: p('fpsHint') }),
  column(p('avgTime'), (r) => r.avgTime, { hint: p('avgTimeHint') }),
  column(p('count'), (r) => r.count, { hint: p('countHint') }),
  column(p('module'), (r) => r.module, { ellipsis: true, width: 180 }),
  column(p('funcName'), (r) => r.funcName, { ellipsis: true, width: 180 })
])
const summaryColumns = computed<DataTableColumns<AnalyticsPerfSummary>>(() => [
  column(p('itemId'), (r) => r.itemId),
  column(p('itemName'), (r) => r.itemName, { width: 140 }),
  column(p('loadTime'), (r) => r.loadTime, { hint: p('forecastHint'), width: 150 }),
  column(p('forecastFps'), (r) => r.forecastFps, { hint: p('forecastHint'), width: 150 }),
  column(p('avgTime'), (r) => r.avgTime),
  column(p('memory'), (r) => r.memory),
  column(p('total'), (r) => r.count, { render: (r) => r.count.toFixed(2) })
])

async function load(): Promise<void> {
  const current = range.value
  detail.value = []
  summary.value = []
  if (!current || items.value.length === 0) return
  const request = { range: current, itemIds: items.value.map((i) => i.id) }
  loading.value = true
  try {
    if (mode.value === 'single') {
      detail.value = (await run(() => analyticsApi.perfDetail(request))) ?? []
    } else {
      summary.value = (await run(() => analyticsApi.perfSummary(request))) ?? []
    }
  } finally {
    loading.value = false
  }
}

// 切换模式清空已选与表格
watch(mode, () => {
  items.value = []
  void load()
})
watch([range, () => items.value.map((i) => i.id).join(',')], () => void load())
</script>

<template>
  <NCard :title="t('analytics.perf.title')" size="small">
    <div class="perf">
      <div class="perf__head">
        <DateRangeBar
          :value="dateValue"
          :shortcuts="shortcuts"
          :window="selectable"
          @update="dates.update"
        />
        <NTabs v-model:value="mode" type="segment" size="small" class="perf__mode">
          <NTab v-for="m in MODES" :key="m" :name="m">
            <NTooltip>
              <template #trigger>{{ t(`analytics.perf.${m}`) }}</template>
              {{ t(`analytics.perf.${m}Hint`) }}
            </NTooltip>
          </NTab>
        </NTabs>
      </div>
      <CompareBar
        :items="chips"
        :focus="null"
        :label="t('analytics.compare.query')"
        :add-label="t('analytics.compare.addModule')"
        :can-add="!(mode === 'single' && items.length === 1)"
        @add="picking = true"
        @remove="(id) => (items = items.filter((i) => i.id !== id))"
      />
      <Transition name="nw-page" mode="out-in">
        <div v-if="hasData || loading" :key="mode" class="perf__table">
          <div v-if="hasData" class="perf__title">{{ title }}</div>
          <NDataTable
            v-if="mode === 'single'"
            :columns="detailColumns"
            :data="detail"
            :loading="loading"
            size="small"
            :scroll-x="900"
          />
          <NDataTable
            v-else
            :columns="summaryColumns"
            :data="summary"
            :loading="loading"
            size="small"
            :scroll-x="1000"
          />
        </div>
        <EmptyState v-else key="empty" :title="t('analytics.perf.empty')" />
      </Transition>
    </div>
    <CompareDialog
      :show="picking"
      tab="pe"
      :initial="items"
      :limit="mode === 'single' ? 1 : 10"
      source="mine"
      @close="picking = false"
      @confirm="(next) => ((items = next), (picking = false))"
    />
  </NCard>
</template>

<style scoped>
.perf {
  display: grid;
  gap: var(--nw-sp-3);
}

.perf__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}

.perf__mode {
  width: auto;
}

.perf__table {
  display: grid;
  gap: var(--nw-sp-2);
}

.perf__title {
  font-weight: 600;
}
</style>
