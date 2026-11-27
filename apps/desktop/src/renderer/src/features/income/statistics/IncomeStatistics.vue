<script setup lang="ts">
/** 收益统计（data-income.md §5.2）：日期区间与快捷、订单状态、联机大厅四个筛选、总收益、订单表、导出与订单详情。 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDatePicker, NInput, NSelect } from 'naive-ui'
import { ArrowLeft, Download } from 'lucide-vue-next'
import type { IncomeOrder } from '../../../../../shared/dto/income'
import { startOfDay } from '../../../lib/date-format'
import OrderDetailDialog from './OrderDetailDialog.vue'
import OrdersTable from './OrdersTable.vue'
import StatisticsSummary from './StatisticsSummary.vue'
import { useIncomeOrders, type OrderTarget } from './use-income-orders'

const props = defineProps<{ target: OrderTarget }>()
const emit = defineEmits<{ back: [] }>()
const { t } = useI18n()

const state = useIncomeOrders(() => props.target)
const { range, refund, lobby, result, phase, queried, page } = state
const detail = ref<IncomeOrder | null>(null)

const DAY = 86_400_000
const back =
  (days: number): (() => [number, number]) =>
  () => {
    const now = Date.now()
    return [startOfDay(now - days * DAY), startOfDay(now)]
  }
const shortcuts = computed(() => ({
  [t('income.stats.shortcuts.yesterday')]: back(1),
  [t('income.stats.shortcuts.week')]: back(7),
  [t('income.stats.shortcuts.month')]: back(30),
  [t('income.stats.shortcuts.quarter')]: back(90),
  [t('income.stats.shortcuts.halfYear')]: back(180)
}))

const refundOptions = computed(() => [
  { label: t('income.stats.refund.all'), value: 0 },
  { label: t('income.stats.refund.refunding'), value: 309 },
  { label: t('income.stats.refund.refunded'), value: 310 }
])
const lobbyFields = ['orderId', 'playerId', 'nickname', 'productName'] as const
const isLobby = computed(() => props.target.kind === 'lobby')
const orders = computed(() => result.value?.orders ?? [])
</script>

<template>
  <div class="stats">
    <header class="stats__head">
      <NButton size="small" quaternary @click="emit('back')">
        <template #icon><ArrowLeft :size="16" /></template>
        {{ t('income.common.back') }}
      </NButton>
      <h2>{{ t('income.stats.title', { name: target.itemName || target.itemId }) }}</h2>
    </header>

    <NCard size="small" class="stats__query">
      <div class="stats__row">
        <NDatePicker
          v-model:value="range"
          type="daterange"
          :start-placeholder="t('income.stats.from')"
          :end-placeholder="t('income.stats.to')"
          :shortcuts="shortcuts"
          :is-date-disabled="(ts: number) => ts > Date.now()"
          :input-readonly="true"
          size="small"
          class="stats__range"
        />
        <label>{{ t('income.stats.refundLabel') }}</label>
        <NSelect
          v-model:value="refund"
          :options="refundOptions"
          clearable
          size="small"
          class="stats__refund"
        />
        <NButton size="small" type="primary" :loading="phase === 'loading'" @click="state.query()">
          {{ t('income.stats.query') }}
        </NButton>
        <NButton size="small" :disabled="orders.length === 0" @click="state.exportOrders()">
          <template #icon><Download :size="14" /></template>
          {{ t('income.stats.export') }}
        </NButton>
      </div>
      <div v-if="isLobby" class="stats__row">
        <template v-for="field in lobbyFields" :key="field">
          <label>{{ t(`income.stats.${field}`) }}</label>
          <NInput v-model:value="lobby[field]" size="small" clearable class="stats__filter" />
        </template>
      </div>
    </NCard>

    <Transition name="nw-fade" mode="out-in">
      <StatisticsSummary
        v-if="result && queried"
        :key="queried.join('-')"
        :result="result"
        :range="queried"
      />
    </Transition>

    <OrdersTable
      v-model:page="page"
      :orders="orders"
      :kind="target.kind"
      :total="result?.total ?? 0"
      :loading="phase === 'loading'"
      :empty-text="state.emptyText.value"
      @view="(o) => (detail = o)"
    />
    <OrderDetailDialog :order="detail" :item-id="target.itemId" @close="detail = null" />
  </div>
</template>

<style scoped>
.stats {
  display: grid;
  gap: var(--nw-sp-3);
}

.stats__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
}

.stats__head h2 {
  margin: 0;
  font-size: var(--nw-fs-lg);
  font-weight: 600;
}

.stats__query :deep(.n-card-content) {
  display: grid;
  gap: var(--nw-sp-2);
}

.stats__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.stats__row label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.stats__range {
  width: 280px;
}

.stats__refund {
  width: 140px;
}

.stats__filter {
  width: 160px;
}
</style>
