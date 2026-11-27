<script setup lang="ts">
/** 收益统计的汇总：总收益（钻石、绿宝石）、订单数、分成金额与每日消费趋势。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import StatCard from '../../../components/base/StatCard.vue'
import TrendChart from '../../../components/base/TrendChart.vue'
import type { IncomeOrders } from '../../../../../shared/dto/income'
import { formatCount } from '../format'
import { dailyTrend, shareTotal } from './order-stats'

const props = defineProps<{ result: IncomeOrders; range: [number, number] }>()
const { t } = useI18n()

const trend = computed(() => dailyTrend(props.result.orders, props.range[0], props.range[1]))
const share = computed(() => shareTotal(props.result.orders))

const cards = computed(() => [
  {
    key: 'diamonds',
    label: t('income.stats.cards.diamonds'),
    hint: t('income.stats.totalLabel'),
    value: formatCount(props.result.totalDiamonds),
    trend: trend.value.diamonds,
    tone: 'info'
  },
  {
    key: 'points',
    label: t('income.stats.cards.points'),
    hint: t('income.stats.totalLabel'),
    value: formatCount(props.result.totalPoints),
    trend: trend.value.points,
    tone: 'success'
  },
  {
    key: 'orders',
    label: t('income.stats.cards.orders'),
    hint: '',
    value: formatCount(props.result.total),
    trend: [],
    tone: 'primary'
  },
  ...(share.value === null
    ? []
    : [
        {
          key: 'share',
          label: t('income.stats.cards.share'),
          hint: t('income.stats.cards.shareHint'),
          value: formatCount(share.value),
          trend: [],
          tone: 'purple'
        }
      ])
])

const series = computed(() => [
  { name: t('income.stats.cards.diamonds'), values: trend.value.diamonds, tone: 'info' },
  { name: t('income.stats.cards.points'), values: trend.value.points, tone: 'success' }
])
</script>

<template>
  <div class="summary">
    <div class="summary__cards">
      <StatCard
        v-for="(card, index) in cards"
        :key="card.key"
        class="nw-rise"
        :style="{ '--i': index }"
        :label="card.label"
        :hint="card.hint"
        :value="card.value"
        :trend="card.trend"
        :tone="card.tone"
      />
    </div>
    <div
      v-if="result.orders.length"
      class="summary__chart nw-rise"
      :style="{ '--i': cards.length }"
    >
      <div class="summary__title">{{ t('income.stats.trend') }}</div>
      <TrendChart :labels="trend.labels" :series="series" :height="200" />
    </div>
  </div>
</template>

<style scoped>
.summary {
  display: grid;
  gap: var(--nw-sp-3);
}

.summary__cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--nw-sp-3);
}

.summary__chart {
  padding: var(--nw-sp-3) var(--nw-sp-4);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
}

.summary__title {
  margin-bottom: var(--nw-sp-2);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}
</style>
