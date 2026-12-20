<script setup lang="ts">
/** 推广数据、历史竞拍与推广位协议三个只读弹窗。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NDataTable,
  NDatePicker,
  NDescriptions,
  NDescriptionsItem,
  NInputNumber,
  type DataTableColumns
} from 'naive-ui'
import type {
  AuctionHistoryRow,
  PromotionApplicationView
} from '../../../../../shared/dto/marketing'
import { useLoader, useRequest } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { formatWeek } from '../format'
import { promotionApi } from './promotion-api'
import AppDialog from '../../../components/base/AppDialog.vue'
import { tableScrollX } from '../../../components/base/table-width'

const props = defineProps<{
  reportRow: PromotionApplicationView | null
  /** 平台开关 show_diamond_content：是否展示钻石收益。 */
  showDiamond: boolean
  historyPositionId: string | null
  /** required：首次进入必须同意或拒绝；view：从顶部按钮打开，只读。 */
  agreement: 'required' | 'view' | null
}>()
const emit = defineEmits<{
  closeReport: []
  closeHistory: []
  agreementDone: []
  closeAgreement: []
}>()
const { t } = useI18n()
const { run } = useRequest()
const ok = <T,>(value: T) => Promise.resolve({ kind: 'ok' as const, value })

const report = useLoader(() =>
  props.reportRow ? promotionApi.report(props.reportRow.id) : ok(null)
)

const months = ref<[number, number] | null>(null)
const minBid = ref<number | null>(null)
const maxBid = ref<number | null>(null)
const page = ref(1)
const monthText = (ms: number) => formatDate(ms).slice(0, 7)
const history = useLoader(() => {
  const id = props.historyPositionId
  if (!id) return ok({ items: [], total: 0 })
  const query = {
    ...(months.value
      ? { fromMonth: monthText(months.value[0]), toMonth: monthText(months.value[1]) }
      : {}),
    ...(minBid.value === null ? {} : { minBid: minBid.value }),
    ...(maxBid.value === null ? {} : { maxBid: maxBid.value })
  }
  return promotionApi.auctionHistory(id, query, (page.value - 1) * 10)
})
const historyColumns = computed<DataTableColumns<AuctionHistoryRow>>(() => [
  {
    title: t('marketing.promotion.columns.applyPeriod'),
    key: 'startAt',
    render: (r) => (r.startAt === null ? '-' : formatWeek(r.startAt))
  },
  { title: t('marketing.promotion.columns.dealPrice'), key: 'bid', render: (r) => `¥${r.bid}` }
])
const search = () => {
  page.value = 1
  void history.load()
}
const clear = () => {
  months.value = null
  minBid.value = null
  maxBid.value = null
  search()
}

const agreementText = useLoader(() => promotionApi.agreement())
async function answer(agree: boolean): Promise<void> {
  if ((await run(() => promotionApi.answerAgreement(agree))) !== undefined) emit('agreementDone')
}

watch(
  () => props.reportRow,
  (row) => row && void report.load()
)
watch(
  () => props.historyPositionId,
  (id) => id && search()
)
watch(
  () => props.agreement,
  (mode) => mode && void agreementText.load(),
  { immediate: true }
)
</script>

<template>
  <AppDialog
    :show="reportRow !== null"
    :title="t('marketing.promotion.report.title')"
    size="md"
    @close="emit('closeReport')"
  >
    <template v-if="reportRow">
      <NDescriptions :column="1" label-placement="left" size="small">
        <NDescriptionsItem :label="t('marketing.promotion.form.period')">{{
          `${formatDate(reportRow.startAt)} - ${formatDate(reportRow.endAt)}`
        }}</NDescriptionsItem>
        <NDescriptionsItem :label="t('marketing.promotion.form.item')">{{
          reportRow.itemName
        }}</NDescriptionsItem>
      </NDescriptions>
      <div v-if="report.data.value" class="report">
        <p>{{ t('marketing.promotion.report.during') }}</p>
        <template v-if="showDiamond">
          <p>{{ t('marketing.promotion.report.diamonds', { n: report.data.value.diamonds }) }}</p>
          <p>{{ t('marketing.promotion.report.among') }}</p>
        </template>
        <p>
          {{ t('marketing.promotion.report.exposure', { n: report.data.value.exposurePercent }) }}
        </p>
        <p>{{ t('marketing.promotion.report.click', { n: report.data.value.clickPercent }) }}</p>
        <p v-if="reportRow.usedDesc" class="report__desc">{{ reportRow.usedDesc }}</p>
      </div>
    </template>
  </AppDialog>

  <AppDialog
    :show="historyPositionId !== null"
    :title="t('marketing.promotion.history.title')"
    size="xl"
    @close="emit('closeHistory')"
  >
    <div class="filters">
      <NDatePicker
        v-model:value="months"
        type="monthrange"
        clearable
        size="small"
        :start-placeholder="t('marketing.promotion.history.startMonth')"
        :end-placeholder="t('marketing.promotion.history.endMonth')"
      />
      <NInputNumber
        v-model:value="minBid"
        :min="0"
        :placeholder="t('marketing.promotion.history.min')"
        size="small"
      />
      <NInputNumber
        v-model:value="maxBid"
        :min="0"
        :placeholder="t('marketing.promotion.history.max')"
        size="small"
      />
      <NButton size="small" type="primary" @click="search">{{
        t('marketing.common.search')
      }}</NButton>
      <NButton size="small" @click="clear">{{ t('marketing.promotion.history.clear') }}</NButton>
    </div>
    <NDataTable
      remote
      :columns="historyColumns"
      :scroll-x="tableScrollX(historyColumns)"
      :data="[...(history.data.value?.items ?? [])]"
      :loading="history.loading.value"
      size="small"
      :pagination="{
        page,
        pageSize: 10,
        itemCount: history.data.value?.total ?? 0,
        onUpdatePage: (p: number) => ((page = p), history.load())
      }"
    />
  </AppDialog>

  <AppDialog
    :show="agreement !== null"
    :title="t('marketing.promotion.agreement.title')"
    size="md"
    :mask-closable="agreement === 'view'"
    :closable="agreement === 'view'"
    @close="emit('closeAgreement')"
  >
    <pre class="agreement nw-selectable">{{ agreementText.data.value?.text ?? '' }}</pre>
    <template v-if="agreement === 'required'" #action>
      <div class="actions">
        <NButton @click="answer(false)">{{ t('marketing.promotion.agreement.disagree') }}</NButton>
        <NButton type="primary" @click="answer(true)">{{
          t('marketing.promotion.agreement.agree')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
  margin-bottom: var(--nw-sp-3);
}

.report {
  margin-top: var(--nw-sp-3);
  padding: var(--nw-sp-3) var(--nw-sp-4);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
  line-height: 1.9;
}

.report p {
  margin: 0;
}

.report__desc {
  margin-top: var(--nw-sp-2) !important;
  color: var(--nw-text-3);
}

.agreement {
  max-height: 50vh;
  overflow: auto;
  margin: 0;
  white-space: pre-wrap;
  font-family: inherit;
  color: var(--nw-text-2);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
