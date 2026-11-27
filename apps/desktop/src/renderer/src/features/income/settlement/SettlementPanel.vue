<script setup lang="ts">
/** 收益结算 › 中国版（data-income.md §5.4）：顶部说明、概览、按月合并的结算表与各弹窗。 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NSpin, type DataTableSortState } from 'naive-ui'
import EmptyState from '../../../components/base/EmptyState.vue'
import type { SettlementMonth } from '../../../../../shared/dto/income'
import { useLoader } from '../../../composables/use-request'
import { incomeApi } from '../income-api'
import AppealDialog from './AppealDialog.vue'
import BonusAgreementDialog from './BonusAgreementDialog.vue'
import ExpressDialog from './ExpressDialog.vue'
import SettlementDetailDialog from './SettlementDetailDialog.vue'
import SettlementInfoDialog from './SettlementInfoDialog.vue'
import SettlementSummary from './SettlementSummary.vue'
import { settlementColumns } from './settlement-columns'
import { useSettlementActions } from './use-settlement-actions'

const { t } = useI18n()
const router = useRouter()
const context = useLoader(() => incomeApi.settlementContext())
const page = ref(1)
const pageSize = ref(20)
const order = ref<'ascend' | 'descend'>('descend')
const rows = useLoader(() =>
  incomeApi.settlements(
    (page.value - 1) * pageSize.value,
    pageSize.value,
    order.value === 'ascend' ? 'ASC' : 'DESC'
  )
)
const account = computed(() => context.data.value?.account ?? null)
const actions = useSettlementActions(account)
const { agreementOpen, info, detail, appealId, expressId } = actions

const columns = computed(() => {
  const ctx = context.data.value
  if (!ctx) return []
  return settlementColumns({
    t: (key, params) => t(key, params ?? {}),
    account: ctx.account,
    usageCostVisible: ctx.usageCostVisible,
    monthOrder: order.value,
    onMain: actions.main,
    onAppeal: actions.appeal,
    onDetail: (target) => void actions.openDetail(target),
    onIncentive: () => void router.push({ name: 'incentive', query: { tab: 'history' } })
  })
})

const pagination = computed(() => ({
  page: page.value,
  pageSize: pageSize.value,
  pageSizes: [10, 20, 50],
  showSizePicker: true,
  showQuickJumper: true,
  itemCount: rows.data.value?.total ?? 0,
  prefix: ({ itemCount }: { itemCount?: number }) =>
    t('income.common.total', { n: itemCount ?? 0 }),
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

function onSorter(state: DataTableSortState | DataTableSortState[] | null): void {
  const s = Array.isArray(state) ? state[0] : state
  order.value = s?.order === 'ascend' ? 'ascend' : 'descend'
  page.value = 1
  void rows.load()
}

function reload(): void {
  info.value = null
  expressId.value = null
  void rows.load()
}

onMounted(() => void Promise.all([context.load(), rows.load()]))
</script>

<template>
  <div class="settle">
    <template v-if="context.data.value">
      <SettlementSummary :months="rows.data.value?.items ?? []" />
      <NSpin :show="actions.busy.value">
        <NDataTable
          remote
          :columns="columns"
          :data="[...(rows.data.value?.items ?? [])]"
          :loading="rows.loading.value"
          :row-key="(r: SettlementMonth) => r.month"
          :pagination="pagination"
          :scroll-x="1700"
          size="small"
          class="settle__table"
          @update:sorter="onSorter"
        />
      </NSpin>
    </template>
    <EmptyState v-else-if="!context.loading.value" :title="t('errors.unknown')">
      <template #action>
        <NButton size="small" @click="context.load()">{{ t('income.settle.retry') }}</NButton>
      </template>
    </EmptyState>

    <BonusAgreementDialog :show="agreementOpen" @done="actions.onAgreement" />
    <SettlementInfoDialog
      :target="info"
      :oversea="account?.oversea ?? false"
      @close="info = null"
      @done="reload"
    />
    <SettlementDetailDialog :target="detail" @close="detail = null" />
    <AppealDialog :income-id="appealId" @close="appealId = null" />
    <ExpressDialog :income-id="expressId" @close="expressId = null" @done="reload" />
  </div>
</template>

<style scoped>
.settle {
  display: grid;
  gap: var(--nw-sp-3);
}

.settle__table :deep(.cells) {
  display: grid;
  grid-template-rows: 1fr 1fr;
}

.settle__table :deep(.cells__item) {
  display: flex;
  align-items: center;
  min-height: 36px;
  padding: var(--nw-sp-1) 0;
}

.settle__table :deep(.cells__item + .cells__item) {
  border-top: 1px dashed var(--nw-border);
}

.settle__table :deep(.cells__placeholder) {
  display: inline-block;
  height: 22px;
}

.settle__table :deep(.tip-cell) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}

.settle__table :deep(.tip-cell__icon) {
  color: var(--nw-text-3);
  cursor: help;
  transition: color var(--nw-dur) var(--nw-ease);
}

.settle__table :deep(.tip-cell__icon:hover) {
  color: var(--nw-primary);
}

.settle__table :deep(.status-cell) {
  display: grid;
  gap: 2px;
}

.settle__table :deep(.status-cell__reason) {
  overflow: hidden;
  max-width: 140px;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: var(--nw-fs-xs);
  color: var(--nw-error);
}

.settle__table :deep(.ops) {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
}
</style>
