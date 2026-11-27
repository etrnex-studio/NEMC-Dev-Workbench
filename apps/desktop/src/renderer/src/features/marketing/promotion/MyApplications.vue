<script setup lang="ts">
/** 申请记录或竞拍记录：列与操作按钮与网页端一致（docs/internal/platform/features/promotion.md §5）。 */
import { computed, h, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NTag, useDialog, type DataTableColumns } from 'naive-ui'
import type {
  PromotionApplicationView,
  PromotionDisplayStatus,
  PromotionMode,
  PromotionPlatform
} from '../../../../../shared/dto/marketing'
import { useLoader, useRequest } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { promotionApi } from './promotion-api'
import { tableScrollX } from '../../../components/base/table-width'

const props = defineProps<{ platform: PromotionPlatform; mode: PromotionMode }>()
const emit = defineEmits<{
  detail: [row: PromotionApplicationView]
  report: [row: PromotionApplicationView]
  edit: [row: PromotionApplicationView]
  switchToAuction: [row: PromotionApplicationView]
  bill: [billId: string]
}>()
const { t } = useI18n()
const dialog = useDialog()
const { run } = useRequest()
const page = ref(1)
const rows = useLoader(() =>
  promotionApi.myApplications(props.platform, props.mode, (page.value - 1) * 10)
)

const STATUS_TYPE: Partial<
  Record<PromotionDisplayStatus, 'success' | 'warning' | 'error' | 'info'>
> = {
  showing: 'success',
  auctionSuccess: 'success',
  ready: 'info',
  payable: 'warning',
  toModify: 'warning',
  unselected: 'warning',
  rejected: 'error',
  auctionFail: 'error',
  payOvertime: 'error',
  forceOffline: 'error'
}

function pay(row: PromotionApplicationView): void {
  dialog.info({
    title: t('marketing.promotion.deposit.auctionPayTitle'),
    content: t('marketing.promotion.deposit.auctionPayContent', { amount: row.bid ?? 0 }),
    positiveText: t('marketing.promotion.deposit.goPay'),
    negativeText: t('common.cancel'),
    onPositiveClick: async () => {
      const bill = await run(() => promotionApi.payAuction(row.id))
      if (bill) emit('bill', bill.billId)
      void rows.load()
    }
  })
}

/** 网页端的按钮条件：查看数据只在电脑版，前往竞拍只在申请记录且不含发烧平台。 */
function actions(row: PromotionApplicationView) {
  const pc = props.platform === 'pc'
  const button = (label: string, onClick: () => void) =>
    h(NButton, { size: 'tiny', onClick }, () => t(label))
  return h('div', { class: 'ops' }, [
    button('marketing.promotion.actions.detail', () => emit('detail', row)),
    row.hasReport && pc
      ? button('marketing.promotion.actions.report', () => emit('report', row))
      : null,
    props.mode === 'apply' && row.canSwitchToAuction && pc && row.positionId !== '14'
      ? button('marketing.promotion.actions.toAuction', () => emit('switchToAuction', row))
      : null,
    row.display === 'toModify'
      ? button('marketing.promotion.actions.correct', () => emit('edit', row))
      : null,
    row.display === 'reviewing'
      ? button('marketing.promotion.actions.edit', () => emit('edit', row))
      : null,
    props.mode === 'auction' && row.display === 'payable'
      ? button('marketing.promotion.actions.pay', () => pay(row))
      : null
  ])
}

const columns = computed<DataTableColumns<PromotionApplicationView>>(() => [
  {
    title: t('marketing.promotion.columns.appliedAt'),
    key: 'appliedAt',
    minWidth: 100,
    render: (r) => formatDate(r.appliedAt)
  },
  {
    title: t('marketing.promotion.columns.period'),
    key: 'startAt',
    minWidth: 190,
    render: (r) => `${formatDate(r.startAt)} - ${formatDate(r.endAt)}`
  },
  {
    title: t('marketing.promotion.columns.position'),
    key: 'slot',
    minWidth: 100,
    render: (r) => t(`marketing.promotion.slots.${r.slot}`)
  },
  {
    title: t('marketing.promotion.columns.status'),
    key: 'display',
    minWidth: 110,
    render: (r) =>
      h(NTag, { size: 'small', bordered: false, type: STATUS_TYPE[r.display] ?? 'default' }, () =>
        t(`marketing.promotion.status.${r.display}`)
      )
  },
  { title: t('marketing.promotion.columns.actions'), key: 'actions', width: 300, render: actions }
])
const pagination = computed(() => ({
  page: page.value,
  pageSize: 10,
  itemCount: rows.data.value?.total ?? 0,
  showQuickJumper: true,
  prefix: ({ itemCount }: { itemCount?: number }) =>
    t('marketing.common.total', { n: itemCount ?? 0 }),
  onUpdatePage: (p: number) => {
    page.value = p
    void rows.load()
  }
}))

onMounted(() => void rows.load())
defineExpose({ reload: () => rows.load() })
</script>

<template>
  <div class="mine">
    <NDataTable
      remote
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="[...(rows.data.value?.items ?? [])]"
      :loading="rows.loading.value"
      :row-key="(r: PromotionApplicationView) => r.id"
      :pagination="pagination"
      size="small"
    />
  </div>
</template>

<style scoped>
.mine {
  display: grid;
  gap: var(--nw-sp-3);
}

.mine :deep(.ops) {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-1);
}
</style>
