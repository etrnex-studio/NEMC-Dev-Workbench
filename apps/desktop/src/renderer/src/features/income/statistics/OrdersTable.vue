<script setup lang="ts">
/** 收益统计的订单表：列与显示条件照网页端（data-income.md §5.2），前端分页每页 15 条，默认按日期升序。 */
import { computed, h } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NTag, type DataTableColumns } from 'naive-ui'
import type { IncomeOrder, IncomeTargetKind } from '../../../../../shared/dto/income'
import { formatDateTimeSec } from '../../../lib/date-format'
import { formatCount } from '../format'
import { ORDERS_PAGE_SIZE } from './use-income-orders'

const props = defineProps<{
  orders: readonly IncomeOrder[]
  kind: IncomeTargetKind
  /** 响应中的 count。 */
  total: number
  loading: boolean
  emptyText: string
}>()
const page = defineModel<number>('page', { required: true })
const emit = defineEmits<{ view: [order: IncomeOrder] }>()
const { t } = useI18n()

const PRICE_TYPES = ['diamond', 'point', 'nosale', 'gift', 'free']
const lobby = computed(() => props.kind === 'lobby')
// 首行有分成比例时才显示分成比例与分成金额两列
const share = computed(() => Boolean(props.orders[0]?.shareRate))

const currency = (o: IncomeOrder, value: number | null) =>
  h('span', { class: 'amount' }, [
    h('i', { class: `amount__dot is-${o.currency}` }),
    value === null ? '-' : formatCount(value)
  ])

const REFUND_TAG = { refunded: 'error', refunding: 'warning', normal: 'default' } as const

// 状态文案来自平台，原样显示
const refundTag = (o: IncomeOrder) =>
  h(NTag, { size: 'small', bordered: false, type: REFUND_TAG[o.refundState] }, () =>
    o.refundStatus === '' ? '-' : o.refundStatus
  )

const byNumber = (pick: (o: IncomeOrder) => number | null) => (a: IncomeOrder, b: IncomeOrder) =>
  (pick(a) ?? 0) - (pick(b) ?? 0)

type Column = DataTableColumns<IncomeOrder>[number]
const title = (key: string): string => t(`income.stats.columns.` + key)

function priceTypeText(o: IncomeOrder): string {
  return PRICE_TYPES.includes(o.priceType)
    ? t(`income.stats.priceTypes.` + o.priceType)
    : o.priceType
}

function limitText(o: IncomeOrder): string {
  if (o.purchaseLimit === -1) return t('income.stats.unlimited')
  return o.purchaseLimit === null ? '-' : String(o.purchaseLimit)
}

const orderIdColumn = (): Column => ({ title: title('orderId'), key: 'orderId', minWidth: 160 })

function headColumns(): Column[] {
  return [
    {
      title: title('date'),
      key: 'createdAt',
      minWidth: 170,
      defaultSortOrder: 'ascend',
      sorter: byNumber((o) => o.createdAt),
      render: (o) => formatDateTimeSec(o.shippedAt)
    },
    { title: title('playerId'), key: 'playerId', minWidth: 110, sorter: 'default' },
    { title: title('priceType'), key: 'priceType', minWidth: 90, render: priceTypeText },
    {
      title: title('price'),
      key: 'price',
      minWidth: 80,
      render: (o) => (o.price === null ? '-' : formatCount(o.price))
    }
  ]
}

const discountColumn = (): Column => ({ title: title('discount'), key: 'discount', minWidth: 90 })
const limitColumn = (): Column => ({
  title: title('purchaseLimit'),
  key: 'purchaseLimit',
  minWidth: 90,
  render: limitText
})
const shareRateColumn = (): Column => ({
  title: title('shareRate'),
  key: 'shareRate',
  minWidth: 90,
  align: 'center'
})

function amountColumns(): Column[] {
  return [
    {
      title: title('amount'),
      key: 'amount',
      minWidth: 110,
      sorter: byNumber((o) => o.amount),
      render: (o) => currency(o, o.amount)
    },
    {
      title: title('status'),
      key: 'refundStatus',
      minWidth: 100,
      render: refundTag
    }
  ]
}

const shareAmountColumn = (): Column => ({
  title: title('shareAmount'),
  key: 'shareAmount',
  minWidth: 110,
  sorter: byNumber((o) => o.shareAmount),
  render: (o) => currency(o, o.shareAmount)
})
const productColumn = (): Column => ({
  title: title('product'),
  key: 'productName',
  minWidth: 120,
  align: 'center',
  ellipsis: { tooltip: true }
})
const actionColumn = (): Column => ({
  title: title('actions'),
  key: 'actions',
  width: 80,
  render: (o) =>
    h(NButton, { size: 'tiny', onClick: () => emit('view', o) }, () => t('income.stats.view'))
})

/** 订单ID与操作只在联机大厅，折扣状态只在模组，分成两列看首行。 */
const columns = computed<DataTableColumns<IncomeOrder>>(() => {
  const only = (flag: boolean, column: () => Column): Column[] => (flag ? [column()] : [])
  return [
    ...only(lobby.value, orderIdColumn),
    ...headColumns(),
    ...only(!lobby.value, discountColumn),
    limitColumn(),
    ...only(share.value, shareRateColumn),
    ...amountColumns(),
    ...only(share.value, shareAmountColumn),
    productColumn(),
    ...only(lobby.value, actionColumn)
  ]
})

const pagination = computed(() => ({
  page: page.value,
  pageSize: ORDERS_PAGE_SIZE,
  prefix: () => t('income.common.total', { n: props.total }),
  onUpdatePage: (p: number) => (page.value = p)
}))
</script>

<template>
  <NDataTable
    :columns="columns"
    :data="[...orders]"
    :loading="loading"
    :row-key="(o: IncomeOrder) => `${o.orderId}-${o.createdAt}-${o.playerId}`"
    :pagination="pagination"
    :scroll-x="1100"
    size="small"
  >
    <template #empty>
      <span class="empty">{{ emptyText }}</span>
    </template>
  </NDataTable>
</template>

<style scoped>
.empty {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

:deep(.amount) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-variant-numeric: tabular-nums;
}

:deep(.amount__dot) {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: var(--nw-info);
}

:deep(.amount__dot.is-emerald) {
  background: var(--nw-success);
}
</style>
