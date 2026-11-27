<script setup lang="ts">
/** 收益结算概览：最近月份的累计可结算收益、本页各月收益与激励合计，以及每月收益柱状图。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import StatCard from '../../../components/base/StatCard.vue'
import TrendChart from '../../../components/base/TrendChart.vue'
import type { SettlementCell, SettlementMonth } from '../../../../../shared/dto/income'
import { formatMonth, formatYuan } from '../format'

const props = defineProps<{ months: readonly SettlementMonth[] }>()
const { t } = useI18n()

type Pick = (c: SettlementCell) => number | null
const valueOf = (m: SettlementMonth, pick: Pick): number | null => {
  const values = [m.pe, m.pc].flatMap((c) => (c && pick(c) !== null ? [pick(c) ?? 0] : []))
  return values.length ? values.reduce((a, b) => a + b, 0) : null
}

const ascending = computed(() => [...props.months].sort((a, b) => a.month.localeCompare(b.month)))
const yuan = (n: number) => t('income.common.yuan', { n: formatYuan(n) })

const cards = computed(() => {
  const months = ascending.value
  const latest = [...months].reverse().find((m) => valueOf(m, (c) => c.availableIncome) !== null)
  const incomes = months.map((m) => valueOf(m, (c) => c.income)).filter((n) => n !== null)
  const incentive = months.reduce((s, m) => s + (valueOf(m, (c) => c.incentiveIncome) ?? 0), 0)
  return [
    {
      key: 'available',
      label: t('income.settle.cards.available'),
      hint: latest
        ? t('income.settle.cards.availableHint', { month: formatMonth(latest.month) })
        : '',
      value: latest ? yuan(valueOf(latest, (c) => c.availableIncome) ?? 0) : '-',
      trend: [] as number[],
      tone: 'primary'
    },
    {
      key: 'income',
      label: t('income.settle.cards.income', { n: incomes.length }),
      hint: '',
      value: yuan(incomes.reduce((a, b) => a + b, 0)),
      trend: incomes,
      tone: 'info'
    },
    {
      key: 'incentive',
      label: t('income.settle.cards.incentive'),
      hint: '',
      value: yuan(incentive),
      trend: [] as number[],
      tone: 'purple'
    }
  ]
})

const chart = computed(() => ({
  labels: ascending.value.map((m) => formatMonth(m.month)),
  series: (['pe', 'pc'] as const).map((p, i) => ({
    name: t(`income.settle.platforms.${p}`),
    values: ascending.value.map((m) => m[p]?.income ?? null),
    tone: i === 0 ? 'primary' : 'info'
  }))
}))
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
    <div v-if="months.length" class="summary__chart nw-rise" :style="{ '--i': cards.length }">
      <div class="summary__title">{{ t('income.settle.trend') }}</div>
      <TrendChart
        kind="bar"
        :labels="chart.labels"
        :series="chart.series"
        :height="200"
        :format="formatYuan"
      />
    </div>
  </div>
</template>

<style scoped>
.summary {
  display: grid;
  grid-template-columns: minmax(220px, 1fr) minmax(0, 2fr);
  gap: var(--nw-sp-3);
}

.summary__cards {
  display: grid;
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

@media (max-width: 900px) {
  .summary {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
