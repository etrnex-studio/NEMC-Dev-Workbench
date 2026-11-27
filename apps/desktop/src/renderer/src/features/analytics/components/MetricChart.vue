<script setup lang="ts">
/** 指标标签与图表：折线图或扇形图（扇形图右侧列出数值为 0 的资源）。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTab, NTabs, NTooltip } from 'naive-ui'
import { Info } from 'lucide-vue-next'
import type { AnalyticsMetric } from '../../../../../shared/dto/analytics'
import EmptyState from '../../../components/base/EmptyState.vue'
import TrendChart, { type ChartSeries } from '../../../components/base/TrendChart.vue'
import { chartFormat } from '../composables/metrics'
import type { PieSlice } from '../composables/track-series'
import PieChart from './PieChart.vue'

const props = defineProps<{
  metrics: readonly AnalyticsMetric[]
  labels: readonly string[]
  series: readonly ChartSeries[]
  slices: readonly PieSlice[]
  pie: boolean
}>()
const metric = defineModel<AnalyticsMetric>('metric', { required: true })
const { t } = useI18n()

const format = computed(() => chartFormat(metric.value))
const zeros = computed(() => props.slices.filter((s) => s.value === 0))
const hasData = computed(() => props.series.some((s) => s.values.some((v) => v !== null)))
</script>

<template>
  <div class="metric">
    <NTabs v-model:value="metric" type="line" size="small">
      <NTab v-for="m in metrics" :key="m" :name="m">
        {{ t(`analytics.metrics.${m}`) }}
        <NTooltip v-if="m === 'refundRate'">
          <template #trigger><Info :size="13" class="metric__hint" /></template>
          {{ t('analytics.refundRateHint') }}
        </NTooltip>
      </NTab>
    </NTabs>
    <Transition name="nw-page" mode="out-in">
      <EmptyState v-if="!hasData" key="empty" :title="t('analytics.common.noData')" />
      <div v-else-if="pie" :key="`pie-${metric}`" class="metric__pie">
        <PieChart :slices="slices" :format="format" />
        <aside class="metric__zeros">
          <div class="metric__zeros-title">{{ t('analytics.track.zeroTitle') }}</div>
          <ul v-if="zeros.length">
            <li v-for="(z, i) in zeros" :key="z.name" class="nw-rise" :style="{ '--i': i }">
              {{ z.name }}
            </li>
          </ul>
          <EmptyState v-else :title="t('analytics.common.noData')" />
        </aside>
      </div>
      <TrendChart
        v-else
        :key="`line-${metric}`"
        :labels="labels"
        :series="series"
        :format="format"
        :height="280"
      />
    </Transition>
  </div>
</template>

<style scoped>
.metric {
  display: grid;
  gap: var(--nw-sp-3);
}

.metric__hint {
  margin-left: var(--nw-sp-1);
  vertical-align: -2px;
  color: var(--nw-text-3);
}

.metric__pie {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  gap: var(--nw-sp-4);
}

.metric__zeros {
  padding: var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  font-size: var(--nw-fs-sm);
}

.metric__zeros-title {
  color: var(--nw-text-2);
}

.metric__zeros ul {
  display: grid;
  gap: var(--nw-sp-1);
  margin: var(--nw-sp-2) 0 0;
  padding: 0;
  list-style: none;
}
</style>
