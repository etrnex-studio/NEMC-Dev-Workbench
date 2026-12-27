<script setup lang="ts">
/** 单组件数据：指标汇总与超越比例、本模组与同类作品的趋势、明细表（docs/internal/platform/features/data-income.md §4.8）。 */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, NSpin } from 'naive-ui'
import { ArrowLeft } from 'lucide-vue-next'
import type { AnalyticsItemMetric, AnalyticsItemView } from '../../../../../shared/dto/analytics'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import StatCard from '../../../components/base/StatCard.vue'
import { tableScrollX } from '../../../components/base/table-width'
import TrendChart from '../../../components/base/TrendChart.vue'
import { useRequest } from '../../../composables/use-request'
import PageLayout from '../../../layouts/PageLayout.vue'
import { useItemBriefsStore } from '../../../stores/item-briefs.store'
import { analyticsApi } from '../analytics-api'
import ItemHeader from '../components/ItemHeader.vue'
import { useDayColumns } from '../composables/day-columns'
import { dayStart, lastDays } from '../composables/dates'
import { useLocalPager } from '../composables/table'
import { RANGE_RULES } from '../../../../../shared/analytics-rules'
import { lastDaysShortcut, useDateRange } from '../composables/use-date-range'
import { useExport } from '../composables/use-export'
import DateRangeBar from '../components/DateRangeBar.vue'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { run } = useRequest()
const { exporting, exportCsv } = useExport()
const pager = useLocalPager()
const columns = useDayColumns()

const query = (key: string): string => {
  const v = route.query[key]
  return typeof v === 'string' ? v : ''
}
const itemId = computed(() => (typeof route.params['id'] === 'string' ? route.params['id'] : ''))
const briefs = useItemBriefsStore()
/** 跳转参数没有带的名称、图标、类别与状态，用组件详情补上。 */
const head = computed(() => {
  const brief = briefs.briefs.get(itemId.value)
  return {
    name: query('name') || brief?.name || '',
    icon: query('icon') || brief?.iconUrl || '',
    type: query('type') || brief?.typeName || '',
    status: query('status') || (brief ? t(`listing.status.${brief.status}`) : '')
  }
})
/** 钻石定价时才有“收益”指标；跳转参数没带定价时用组件详情。 */
const diamond = computed(
  () => (query('price') || briefs.briefs.get(itemId.value)?.priceType) === 'diamond'
)
const view = shallowRef<AnalyticsItemView | null>(null)
const loading = ref(false)
const metric = ref<AnalyticsItemMetric>('buys')
const dates = useDateRange({
  shortcuts: [7, 14].map(lastDaysShortcut),
  initial: () => lastDays(7)
})
const { value: dateValue, range, shortcuts } = dates
/** 只能选择今天前 15 天到昨天。 */
const selectable: [number, number] = [dayStart(-RANGE_RULES.item.pastDays), dayStart(-1)]

const metrics = computed<AnalyticsItemMetric[]>(() =>
  diamond.value
    ? ['buys', 'dau', 'follows', 'diamonds', 'playtime']
    : ['buys', 'dau', 'follows', 'playtime']
)
const label = (m: AnalyticsItemMetric): string =>
  t(m === 'follows' ? 'analytics.columns.itemFollows' : `analytics.metrics.${m}`)
const current = computed(() => view.value?.metrics[metric.value] ?? null)
const series = computed(() => [
  { name: t('analytics.item.self'), tone: 'primary', values: current.value?.own ?? [] },
  { name: t('analytics.item.peer'), tone: 'info', values: current.value?.peer ?? [] }
])
const passText = (pass: number | null): string =>
  pass === null ? '' : t('analytics.item.pass', { n: pass.toFixed(2) })
const trend = (values: readonly (number | null)[]): number[] =>
  values.filter((v): v is number => v !== null)
const itemColumns = computed(() => columns.item(diamond.value))

async function load(): Promise<void> {
  const period = range.value
  if (!period || !itemId.value) return
  loading.value = true
  try {
    view.value = (await run(() => analyticsApi.item(itemId.value, period))) ?? null
    pager.reset()
  } finally {
    loading.value = false
  }
}

function exportData(): void {
  if (!range.value) return
  void exportCsv({ page: 'item', itemId: itemId.value, range: range.value, diamond: diamond.value })
}

function back(): void {
  if (window.history.length > 1) router.back()
  else void router.push({ name: 'analytics' })
}

watch([range, itemId], () => void load())
watch(itemId, (id) => void briefs.ensure([id]), { immediate: true })
onMounted(() => void load())
</script>

<template>
  <PageLayout>
    <PageHeader
      :title="head.name || itemId || t('nav.analytics')"
      :crumbs="[t('nav.groups.data'), t('nav.analytics')]"
    >
      <template #actions>
        <NButton size="small" @click="back">
          <template #icon><ArrowLeft :size="14" /></template>
          {{ t('analytics.item.back') }}
        </NButton>
      </template>
    </PageHeader>
    <NCard v-if="!itemId">
      <EmptyState :title="t('analytics.item.missing')" />
    </NCard>
    <template v-else>
      <ItemHeader
        :id="itemId"
        :name="head.name"
        :icon="head.icon"
        :type="head.type"
        :status="head.status"
        :rating="view?.rating ?? null"
      />
      <NCard :title="t('analytics.item.statsTitle')" size="small">
        <div class="stats">
          <div class="stats__head">
            <DateRangeBar
              :value="dateValue"
              :shortcuts="shortcuts"
              :window="selectable"
              @update="dates.update"
            />
            <span class="stats__hint">{{ t('analytics.item.defaultHint') }}</span>
          </div>
          <NSpin :show="loading">
            <div v-if="view" class="stats__cards">
              <StatCard
                v-for="(m, i) in metrics"
                :key="m"
                class="nw-rise"
                :class="{ 'is-active': m === metric }"
                :style="{ '--i': i }"
                :label="label(m)"
                :value="view.metrics[m].total.toLocaleString()"
                :delta="passText(view.metrics[m].pass)"
                :trend="trend(view.metrics[m].own)"
                @click="metric = m"
              />
            </div>
            <p v-if="current && current.pass !== null" class="stats__sentence">
              {{
                t('analytics.item.sentence', {
                  metric: label(metric),
                  value: current.total.toLocaleString(),
                  n: current.pass.toFixed(2)
                })
              }}
            </p>
            <Transition name="nw-page" mode="out-in">
              <TrendChart
                :key="metric"
                :labels="view?.dates ?? []"
                :series="series"
                :height="260"
              />
            </Transition>
          </NSpin>
        </div>
      </NCard>
      <NCard :title="t('analytics.item.detailTitle')" size="small">
        <template #header-extra>
          <NButton size="small" secondary :loading="exporting" @click="exportData">{{
            t('analytics.common.export')
          }}</NButton>
        </template>
        <NDataTable
          :columns="itemColumns"
          :data="[...(view?.rows ?? [])]"
          :loading="loading"
          :pagination="pager.pagination.value"
          :scroll-x="tableScrollX(itemColumns)"
          size="small"
        />
      </NCard>
    </template>
  </PageLayout>
</template>

<style scoped>
.stats {
  display: grid;
  gap: var(--nw-sp-3);
}

.stats__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-3);
}

.stats__hint {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.stats__cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--nw-sp-3);
  margin-bottom: var(--nw-sp-3);
}

.stats__cards > .is-active {
  border-color: var(--nw-primary);
}

.stats__cards > * {
  cursor: pointer;
}

.stats__sentence {
  margin: var(--nw-sp-2) 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}
</style>
