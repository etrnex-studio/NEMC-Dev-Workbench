<script setup lang="ts">
/** 批量赠送：模板、上传建单、订单列表、明细、验证码支付、删除与导出。 */
import { isOk } from '@workbench/shared'
import { computed, h, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NDataTable,
  NDatePicker,
  NInput,
  NSelect,
  NTag,
  useDialog,
  type DataTableColumns
} from 'naive-ui'
import type { BatchGiftOrder, BatchGiftOrderQuery } from '../../../../../shared/dto/marketing'
import { useLoader, useRequest } from '../../../composables/use-request'
import { formatDateTimeMin } from '../../../lib/date-format'
import BatchGiftDialogs from './BatchGiftDialogs.vue'
import { batchGiftApi } from './batch-gift-api'
import { tableScrollX } from '../../../components/base/table-width'

defineProps<{ demo: boolean }>()
const { t } = useI18n()
const dialog = useDialog()
const { run } = useRequest()
const STATUSES = ['created', 'paying', 'delivering', 'completed', 'closed'] as const
const filters = reactive<{
  orderId: string
  status: BatchGiftOrderQuery['status'] | null
  range: [number, number] | null
}>({ orderId: '', status: null, range: null })
const page = ref(1)
const detailId = ref<string | null>(null)
const payId = ref<string | null>(null)
let poll: ReturnType<typeof setTimeout> | undefined

const query = (): BatchGiftOrderQuery => ({
  ...(filters.orderId.trim() ? { orderId: filters.orderId.trim() } : {}),
  ...(filters.status ? { status: filters.status } : {}),
  ...(filters.range ? { from: filters.range[0], to: filters.range[1] } : {})
})
const orders = useLoader(() => batchGiftApi.orders(query(), (page.value - 1) * 10))
const search = () => {
  page.value = 1
  void orders.load()
}
const payable = (o: BatchGiftOrder) => o.status === 'created' || o.status === 'paying'

function confirmPay(o: BatchGiftOrder): void {
  dialog.warning({
    title: t('marketing.batchGift.payTitle'),
    content: t('marketing.batchGift.payConfirm', {
      id: o.id,
      amount: o.estimatedAmount,
      count: o.totalCount
    }),
    positiveText: t('marketing.batchGift.sendCode'),
    negativeText: t('common.cancel'),
    onPositiveClick: async () => {
      if ((await run(() => batchGiftApi.sendCode(o.id))) !== undefined) payId.value = o.id
    }
  })
}

function confirmRemove(o: BatchGiftOrder): void {
  dialog.warning({
    title: t('marketing.batchGift.remove'),
    content: t('marketing.batchGift.removeConfirm', { id: o.id }),
    positiveText: t('marketing.batchGift.remove'),
    negativeText: t('common.cancel'),
    onPositiveClick: async () =>
      void (
        (await run(() => batchGiftApi.remove(o.id), t('marketing.batchGift.removed'))) !==
          undefined && orders.load()
      )
  })
}

/** 支付后发货是异步的：间隔逐步拉长地刷新，直到不再处于发货中。 */
function watchDelivery(id: string, attempt = 0, delay = 3000): void {
  clearTimeout(poll)
  if (attempt >= 60) return
  poll = setTimeout(async () => {
    // 与网页端一致：查询订单明细的状态，出错时按原间隔重试
    const detail = await batchGiftApi.detail(id)
    if (isOk(detail) && detail.value.status !== 'delivering') return void orders.load()
    watchDelivery(id, attempt + 1, isOk(detail) ? Math.min(delay + 1000, 10_000) : delay)
  }, delay)
}

function paid(): void {
  const id = payId.value
  payId.value = null
  void orders.load()
  if (id) watchDelivery(id)
}

const actions = (o: BatchGiftOrder) => {
  const link = (label: string, onClick: () => void, type: 'primary' | 'error' = 'primary') =>
    h(NButton, { text: true, type, class: 'gap', onClick }, () => label)
  return [
    link(t('marketing.batchGift.detail'), () => (detailId.value = o.id)),
    o.status === 'completed' && o.hasReport
      ? link(
          t('marketing.batchGift.export'),
          () => void run(() => batchGiftApi.exportDetail(o.id), t('marketing.batchGift.saved'))
        )
      : null,
    payable(o) ? link(t('marketing.batchGift.pay'), () => confirmPay(o)) : null,
    payable(o) ? link(t('marketing.batchGift.remove'), () => confirmRemove(o), 'error') : null
  ]
}
const result = (o: BatchGiftOrder) =>
  o.status === 'delivering' || o.status === 'completed'
    ? t('marketing.batchGift.result', { success: o.successCount, fail: o.failCount }) +
      (o.timeoutCount ? t('marketing.batchGift.unknownCount', { count: o.timeoutCount }) : '')
    : '-'
const columns = computed<DataTableColumns<BatchGiftOrder>>(() => [
  { title: t('marketing.batchGift.columns.id'), key: 'id' },
  { title: t('marketing.batchGift.columns.total'), key: 'totalCount' },
  { title: t('marketing.batchGift.columns.estimated'), key: 'estimatedAmount' },
  {
    title: t('marketing.batchGift.columns.actual'),
    key: 'actualAmount',
    render: (o) => o.actualAmount ?? '-'
  },
  { title: t('marketing.batchGift.columns.result'), key: 'result', render: result },
  {
    title: t('marketing.batchGift.columns.status'),
    key: 'status',
    render: (o) =>
      h(
        NTag,
        {
          size: 'small',
          bordered: false,
          type: o.status === 'completed' ? 'success' : payable(o) ? 'warning' : 'default'
        },
        () => t(`marketing.batchGift.status.${o.status}`)
      )
  },
  {
    title: t('marketing.batchGift.columns.created'),
    key: 'createdAt',
    render: (o) => formatDateTimeMin(o.createdAt)
  },
  { title: '', key: 'actions', align: 'right', render: actions }
])
const statusOptions = computed(() =>
  STATUSES.map((s) => ({ label: t(`marketing.batchGift.status.${s}`), value: s }))
)

async function create(): Promise<void> {
  const created = await run(() => batchGiftApi.create())
  if (!created) return
  dialog.success({
    title: t('marketing.batchGift.createdTitle'),
    content: t('marketing.batchGift.created', {
      total: created.totalCount,
      dedup: created.dedupCount,
      amount: created.estimatedAmount
    }),
    positiveText: t('marketing.common.confirm')
  })
  search()
}

onMounted(() => void orders.load())
onBeforeUnmount(() => clearTimeout(poll))
</script>

<template>
  <div class="gift">
    <div class="gift__bar">
      <NInput
        v-model:value="filters.orderId"
        :placeholder="t('marketing.batchGift.columns.id')"
        clearable
        size="small"
        class="gift__id"
        @update:value="search"
      />
      <NSelect
        v-model:value="filters.status"
        :options="statusOptions"
        :placeholder="t('marketing.batchGift.allStatus')"
        clearable
        size="small"
        class="gift__status"
        @update:value="search"
      />
      <NDatePicker
        v-model:value="filters.range"
        type="daterange"
        clearable
        size="small"
        @update:value="search"
      />
      <span class="gift__spacer" />
      <NButton
        size="small"
        @click="run(() => batchGiftApi.saveTemplate(), t('marketing.batchGift.saved'))"
        >{{ t('marketing.batchGift.template') }}</NButton
      >
      <NButton size="small" type="primary" @click="create">{{
        t('marketing.batchGift.upload')
      }}</NButton>
    </div>
    <NDataTable
      remote
      class="gift__table"
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="[...(orders.data.value?.items ?? [])]"
      :loading="orders.loading.value"
      :row-key="(o: BatchGiftOrder) => o.id"
      :pagination="{
        page,
        pageSize: 10,
        itemCount: orders.data.value?.total ?? 0,
        onUpdatePage: (p: number) => ((page = p), orders.load())
      }"
      size="small"
    />
    <BatchGiftDialogs
      :detail-id="detailId"
      :pay-id="payId"
      :demo="demo"
      @close-detail="detailId = null"
      @close-pay="payId = null"
      @paid="paid"
    />
  </div>
</template>

<style scoped>
.gift {
  display: grid;
  gap: var(--nw-sp-3);
}

.gift__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.gift__id {
  width: 200px;
}

.gift__status {
  width: 140px;
}

.gift__spacer {
  flex: 1;
}

.gift__table :deep(.gap) {
  margin-left: var(--nw-sp-2);
}
</style>
