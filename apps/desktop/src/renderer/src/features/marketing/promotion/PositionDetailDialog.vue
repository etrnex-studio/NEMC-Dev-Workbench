<script setup lang="ts">
/** 某个位置某一周的申请或出价情况；竞拍中标且可开票的行在这里申请发票。 */
import { computed, h, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NTag, type DataTableColumns } from 'naive-ui'
import type {
  PositionApplicationRow,
  PromotionMode,
  PromotionSlotKey
} from '../../../../../shared/dto/marketing'
import { useLoader } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { periodOf } from './calendar-rules'
import { promotionApi } from './promotion-api'
import AppDialog from '../../../components/base/AppDialog.vue'
import { tableScrollX } from '../../../components/base/table-width'

export interface PositionDetailTarget {
  slotKey: PromotionSlotKey
  positionId: string
  mode: PromotionMode
  weekStart: number
}

// 网页端在这里写死了开票联系邮箱
const INVOICE_EMAIL = 'minecraftstarter@163.com'

const props = defineProps<{ target: PositionDetailTarget | null; tutorialUrl: string }>()
const emit = defineEmits<{ close: []; invoice: [applicationId: string] }>()
const { t } = useI18n()
const page = ref(1)
const rows = useLoader(() =>
  props.target
    ? promotionApi.positionApplications(
        props.target.positionId,
        props.target.weekStart,
        (page.value - 1) * 10
      )
    : Promise.resolve({ kind: 'ok' as const, value: { items: [], total: 0 } })
)
const auction = computed(() => props.target?.mode === 'auction')
const title = computed(() => {
  const target = props.target
  if (!target) return ''
  const mode = t(
    auction.value ? 'marketing.promotion.actions.bid' : 'marketing.promotion.actions.apply'
  )
  return t('marketing.promotion.positionDetail.title', {
    position: t(`marketing.promotion.titles.${target.slotKey}`),
    mode
  })
})
const period = computed(() => {
  const target = props.target
  if (!target) return ''
  const p = periodOf(target.slotKey, target.weekStart)
  return t('marketing.promotion.form.periodValue', {
    from: formatDate(p.from),
    to: formatDate(p.to)
  })
})

function developerCell(r: PositionApplicationRow) {
  const won = r.won
    ? h(NTag, { size: 'tiny', type: 'success', bordered: false, class: 'won' }, () =>
        t('marketing.promotion.won')
      )
    : null
  return h('span', [r.developerName, won])
}

/** 开票状态原样显示；可以申请时显示为按钮。 */
function invoiceCell(r: PositionApplicationRow) {
  if (!r.canApplyInvoice) return r.invoiceStatus
  return h(
    NButton,
    { size: 'tiny', onClick: () => emit('invoice', r.applicationId) },
    () => r.invoiceStatus
  )
}

const columns = computed<DataTableColumns<PositionApplicationRow>>(() => [
  {
    title: t('marketing.promotion.columns.developer'),
    key: 'developerName',
    render: developerCell
  },
  { title: t('marketing.promotion.columns.item'), key: 'itemName' },
  ...(auction.value
    ? [
        {
          title: t('marketing.promotion.columns.bid'),
          key: 'bid',
          render: (r: PositionApplicationRow) => (r.bid === null ? '-' : String(r.bid))
        },
        { title: t('marketing.promotion.columns.invoice'), key: 'invoice', render: invoiceCell }
      ]
    : [])
])
const pagination = computed(() => ({
  page: page.value,
  pageSize: 10,
  itemCount: rows.data.value?.total ?? 0,
  onUpdatePage: (p: number) => {
    page.value = p
    void rows.load()
  }
}))

watch(
  () => props.target,
  (value) => {
    page.value = 1
    if (value) void rows.load()
  }
)
defineExpose({ reload: () => rows.load() })
</script>

<template>
  <AppDialog :show="target !== null" :title="title" size="lg" @close="emit('close')">
    <div class="head">
      <div>
        <p class="head__label">{{ t('marketing.promotion.form.period') }}</p>
        <p class="head__value">{{ period }}</p>
      </div>
      <NButton v-if="tutorialUrl" size="small" @click="promotionApi.openExternal(tutorialUrl)">{{
        t('marketing.common.rules')
      }}</NButton>
    </div>
    <NDataTable
      remote
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="[...(rows.data.value?.items ?? [])]"
      :loading="rows.loading.value"
      :pagination="pagination"
      size="small"
    />
    <p v-if="auction" class="hint">
      {{ t('marketing.promotion.invoiceTip', { email: INVOICE_EMAIL }) }}
    </p>
  </AppDialog>
</template>

<style scoped>
.head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: var(--nw-sp-3);
}

.head p {
  margin: 0;
}

.head__label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.head__value {
  font-variant-numeric: tabular-nums;
}

.hint {
  margin: var(--nw-sp-2) 0 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

:deep(.won) {
  margin-left: var(--nw-sp-2);
}
</style>
