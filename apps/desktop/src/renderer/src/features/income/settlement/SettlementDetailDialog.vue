<script setup lang="ts">
/** 收益详情（data-income.md §5.7）：分成与扣减、实际收益、发票方式与结算进度；收款与实名信息不显示。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NStep, NSteps } from 'naive-ui'
import { Lock } from 'lucide-vue-next'
import AppDialog from '../../../components/base/AppDialog.vue'
import { exchangeRateText, formatYuan } from '../format'
import { settlementSteps, showsFailReasonBelow } from './settlement-rules'
import type { DetailTarget } from './use-settlement-actions'

const props = defineProps<{ target: DetailTarget | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

const yuan = (n: number | null): string => t('income.common.yuan', { n: formatYuan(n ?? 0) })
const minus = (n: number | null): string =>
  n ? t('income.common.minusYuan', { n: formatYuan(n) }) : ''

const gains = computed(() => {
  const d = props.target?.detail
  if (!d) return []
  return [
    { key: 'developerShare', note: '', value: formatYuan(d.developerShare ?? 0) },
    { key: 'allowance', note: t('income.detail.allowanceNote'), value: yuan(d.incentiveIncome) },
    { key: 'tax', note: '', value: yuan(d.tax) },
    { key: 'rate', note: '', value: exchangeRateText(d.exchangeRate) },
    { key: 'cash', note: '', value: yuan(d.availableIncome) }
  ]
})

const deductions = computed(() => {
  const d = props.target?.detail
  if (!d) return []
  const fee =
    d.techServiceFee === null
      ? ''
      : t('income.common.minusYuan', { n: formatYuan(d.techServiceFee) })
  return [
    { key: 'submittedTax', value: minus(d.tax) },
    { key: 'techFee', value: fee },
    { key: 'adjust', value: minus(d.adjustMoney) }
  ]
})

const actual = computed(() => {
  const d = props.target?.detail
  return yuan(d ? d.correctTaxIncome || d.taxIncome : null)
})

const method = computed(() => {
  const m = props.target?.detail.invoiceMethod
  return m ? t(`income.methods.${m}`) : '-'
})

const STEP_KEYS = ['start', 'review', 'paying', 'paid'] as const
const progress = computed(() => {
  const target = props.target
  if (!target || target.cell.status === 'init') return null
  const step = settlementSteps(target.cell.settleStep)
  const reason = target.detail.failReason
  return {
    ...step,
    titles: STEP_KEYS.map((k, i) =>
      t(`income.detail.steps.${i === 3 && step.failed ? step.failed : k}`)
    ),
    reason: showsFailReasonBelow(target.cell.settleStep, reason) ? reason : ''
  }
})
</script>

<template>
  <AppDialog
    :show="target !== null"
    :title="t('income.detail.title')"
    size="sm"
    @close="emit('close')"
  >
    <div v-if="target" class="detail">
      <ul class="detail__group">
        <li v-for="(row, index) in gains" :key="row.key" class="nw-rise" :style="{ '--i': index }">
          <span
            >{{ t(`income.detail.${row.key}`) }}<small v-if="row.note">{{ row.note }}</small></span
          >
          <span class="detail__value">{{ row.value }}</span>
        </li>
      </ul>
      <ul class="detail__group is-muted">
        <li v-for="row in deductions" :key="row.key">
          <span>{{ t(`income.detail.${row.key}`) }}</span>
          <span class="detail__value">{{ row.value }}</span>
        </li>
      </ul>
      <div class="detail__total">
        <span>{{ t('income.detail.actual') }}</span>
        <strong>{{ actual }}</strong>
      </div>
      <ul class="detail__group">
        <li>
          <span>{{ t('income.detail.method') }}</span>
          <span>{{ method }}</span>
        </li>
      </ul>
      <p class="detail__private"><Lock :size="13" />{{ t('income.detail.privateHint') }}</p>
      <div v-if="progress" class="detail__steps">
        <NSteps :current="progress.current" :status="progress.status" size="small">
          <NStep v-for="(title, index) in progress.titles" :key="index" :title="title" />
        </NSteps>
        <p v-if="progress.reason" class="detail__reason nw-selectable">{{ progress.reason }}</p>
      </div>
    </div>
    <template #action>
      <div class="actions">
        <NButton type="primary" @click="emit('close')">{{ t('income.common.confirm') }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.detail {
  display: grid;
  gap: var(--nw-sp-3);
}

.detail__group {
  display: grid;
  gap: var(--nw-sp-2);
  margin: 0;
  padding: 0 0 var(--nw-sp-3);
  list-style: none;
  border-bottom: 1px dashed var(--nw-border-strong);
}

.detail__group li {
  display: flex;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}

.detail__group small {
  margin-left: var(--nw-sp-1);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.detail__group.is-muted {
  color: var(--nw-text-3);
}

.detail__value {
  font-variant-numeric: tabular-nums;
}

.detail__total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.detail__total strong {
  font-size: var(--nw-fs-xl);
  font-variant-numeric: tabular-nums;
}

.detail__private {
  display: flex;
  align-items: flex-start;
  gap: var(--nw-sp-2);
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.detail__private svg {
  flex: none;
  margin-top: 4px;
}

.detail__steps {
  padding-top: var(--nw-sp-2);
}

.detail__reason {
  margin: var(--nw-sp-2) 0 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-error);
}

.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
