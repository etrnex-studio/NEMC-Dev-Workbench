<script setup lang="ts">
/** 激励历史：本月激励金与每月激励金变动（手机版），服务端分页。 */
import { computed, h, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NDataTable, NTag, type DataTableColumns } from 'naive-ui'
import { Coins } from 'lucide-vue-next'
import type { IncentiveHistoryRow } from '../../../../../shared/dto/incentive'
import { tableScrollX } from '../../../components/base/table-width'
import { useLoader } from '../../../composables/use-request'
import { formatAmount } from '../format'
import { incentiveApi } from '../incentive-api'

defineProps<{ monthFund: number }>()
const { t } = useI18n()
const page = ref(1)
const pageSize = ref(10)
const rows = useLoader(() =>
  incentiveApi.history((page.value - 1) * pageSize.value, pageSize.value)
)

const STATUS_TYPE = { 0: 'default', 1: 'info', 2: 'success', 3: 'error' } as const

// 增加为绿色、扣减为红色，带正负号
function amountCell(n: number) {
  const tone = n > 0 ? 'is-up' : 'is-down'
  return h(
    'span',
    { class: ['amount', n === 0 ? '' : tone] },
    `${n > 0 ? '+' : ''}${formatAmount(n)}`
  )
}

const columns = computed<DataTableColumns<IncentiveHistoryRow>>(() => [
  {
    title: t('incentive.history.month'),
    key: 'month',
    minWidth: 120,
    render: (r) => r.month || '-'
  },
  {
    title: t('incentive.history.source'),
    key: 'source',
    minWidth: 200,
    render: (r) => r.source || '-'
  },
  {
    title: t('incentive.history.amount'),
    key: 'amount',
    minWidth: 140,
    render: (r) => amountCell(r.amount)
  },
  {
    title: t('incentive.history.status'),
    key: 'status',
    minWidth: 120,
    render: (r) =>
      r.status === null
        ? '-'
        : h(NTag, { size: 'small', bordered: false, type: STATUS_TYPE[r.status] }, () =>
            t(`incentive.history.statuses.${r.status}`)
          )
  }
])

const pagination = computed(() => ({
  page: page.value,
  pageSize: pageSize.value,
  pageSizes: [10, 20, 50],
  showSizePicker: true,
  showQuickJumper: true,
  itemCount: rows.data.value?.total ?? 0,
  prefix: ({ itemCount }: { itemCount?: number }) => t('incentive.total', { n: itemCount ?? 0 }),
  onUpdatePage: (p: number) => {
    page.value = p
    void rows.load()
  },
  onUpdatePageSize: (size: number) => {
    pageSize.value = size
    page.value = 1
    void rows.load()
  }
}))

void rows.load()
</script>

<template>
  <div class="history">
    <NCard size="small" class="nw-rise">
      <div class="history__fund">
        <span>{{ t('incentive.fund.title') }}</span>
        <Coins :size="22" class="history__icon" />
        <b>{{ formatAmount(monthFund) }}</b>
      </div>
    </NCard>
    <div class="nw-rise" :style="{ '--i': 1 }">
      <NDataTable
        remote
        size="small"
        :columns="columns"
        :data="[...(rows.data.value?.items ?? [])]"
        :loading="rows.loading.value"
        :pagination="pagination"
        :row-key="(r: IncentiveHistoryRow) => `${r.month}-${r.source}-${r.amount}`"
        :scroll-x="tableScrollX(columns)"
      />
    </div>
  </div>
</template>

<style scoped>
.history {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-3);
}

.history__fund {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  color: var(--nw-text-2);
}

.history__fund b {
  font-size: var(--nw-fs-xl);
  font-variant-numeric: tabular-nums;
  color: var(--nw-text);
}

.history__icon {
  color: var(--nw-warning);
}

.history :deep(.amount) {
  font-variant-numeric: tabular-nums;
}

.history :deep(.amount.is-up) {
  color: var(--nw-success);
}

.history :deep(.amount.is-down) {
  color: var(--nw-error);
}
</style>
