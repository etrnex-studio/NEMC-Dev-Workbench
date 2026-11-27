<script setup lang="ts">
/** 联机大厅订单详情：订单信息与相关事件时间（只支持 180 天内）。 */
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NDataTable, NDescriptions, NDescriptionsItem, type DataTableColumns } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'
import type { IncomeOrder, IncomeOrderEvent } from '../../../../../shared/dto/income'
import { useLoader } from '../../../composables/use-request'
import { formatDateTimeMin, formatDateTimeSec } from '../../../lib/date-format'
import { formatCount } from '../format'
import { incomeApi } from '../income-api'
import { tableScrollX } from '../../../components/base/table-width'

const props = defineProps<{ order: IncomeOrder | null; itemId: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

const events = useLoader(() =>
  props.order
    ? incomeApi.orderEvents(props.itemId, props.order.orderId)
    : Promise.resolve({ kind: 'ok' as const, value: [] })
)

const columns = computed<DataTableColumns<IncomeOrderEvent>>(() => [
  { title: t('income.order.event'), key: 'name' },
  {
    title: t('income.order.eventTime'),
    key: 'at',
    render: (e) => (e.at === null ? t('income.order.noRecord') : formatDateTimeMin(e.at))
  }
])

watch(
  () => props.order,
  (order) => {
    events.data.value = null
    if (order) void events.load()
  }
)
</script>

<template>
  <AppDialog
    :show="order !== null"
    :title="t('income.order.title')"
    size="md"
    @close="emit('close')"
  >
    <template v-if="order">
      <NDescriptions :column="1" label-placement="left" size="small" bordered>
        <NDescriptionsItem :label="t('income.order.orderId')">{{
          order.orderId
        }}</NDescriptionsItem>
        <NDescriptionsItem :label="t('income.order.time')">{{
          formatDateTimeSec(order.shippedAt)
        }}</NDescriptionsItem>
        <NDescriptionsItem :label="t('income.order.playerId')">{{
          order.playerId
        }}</NDescriptionsItem>
        <NDescriptionsItem :label="t('income.order.amount')">{{
          formatCount(order.amount)
        }}</NDescriptionsItem>
        <NDescriptionsItem :label="t('income.order.product')">{{
          order.productName
        }}</NDescriptionsItem>
      </NDescriptions>
      <div class="events">
        <div class="events__title">{{ t('income.order.events') }}</div>
        <NDataTable
          :columns="columns"
          :scroll-x="tableScrollX(columns)"
          :data="events.data.value ?? []"
          :loading="events.loading.value"
          size="small"
        />
        <p class="events__limit">{{ t('income.order.limit') }}</p>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.events {
  display: grid;
  gap: var(--nw-sp-2);
  margin-top: var(--nw-sp-4);
}

.events__title {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.events__limit {
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}
</style>
