<script setup lang="ts">
/**
 * 竞拍保证金：不足时显示缴纳框（应缴金额、去支付），足够时显示已缴金额与退回。
 * 缴纳只创建订单，支付在开发者平台网页端完成。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, useDialog } from 'naive-ui'
import type { DepositInfo } from '../../../../../shared/dto/marketing'
import { useRequest } from '../../../composables/use-request'
import { promotionApi } from './promotion-api'

const props = defineProps<{
  deposit: DepositInfo
  required: number
  condition: string
  canPay: boolean
}>()
const emit = defineEmits<{ changed: []; bill: [billId: string] }>()
const { t } = useI18n()
const dialog = useDialog()
const { run } = useRequest()

const due = computed(() => Math.max(0, Number((props.required - props.deposit.amount).toFixed(2))))
const enough = computed(() => props.deposit.amount >= props.required)

async function pay(): Promise<void> {
  const bill = await run(() => promotionApi.payDeposit(due.value))
  if (bill) emit('bill', bill.billId)
  emit('changed')
}

function refund(): void {
  dialog.warning({
    title: t('marketing.promotion.deposit.refund'),
    content: t('marketing.promotion.deposit.refundConfirm'),
    positiveText: t('marketing.common.confirm'),
    negativeText: t('common.cancel'),
    onPositiveClick: async () => {
      await run(() => promotionApi.refundDeposit(), t('marketing.promotion.deposit.refunded'))
      emit('changed')
    }
  })
}
</script>

<template>
  <div v-if="enough" class="line">
    <span>{{ t('marketing.promotion.deposit.paid', { amount: deposit.amount }) }}</span>
    <NButton v-if="deposit.refundable" size="tiny" @click="refund">{{
      t('marketing.promotion.deposit.refund')
    }}</NButton>
  </div>
  <NCard v-else class="box nw-rise">
    <div class="box__due">
      <span>{{ t('marketing.promotion.deposit.due') }}</span>
      <b>{{ `￥${due}` }}</b>
      <NButton type="primary" :disabled="!canPay" @click="pay">{{
        t('marketing.promotion.deposit.pay')
      }}</NButton>
    </div>
    <p v-if="!canPay && condition" class="box__tip">{{ condition }}</p>
  </NCard>
</template>

<style scoped>
.line {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.box {
  justify-self: center;
  width: min(560px, 100%);
}

.box__due {
  display: flex;
  align-items: baseline;
  gap: var(--nw-sp-3);
}

.box__due b {
  font-size: 28px;
  font-variant-numeric: tabular-nums;
  color: var(--nw-warning);
}

.box__due .n-button {
  margin-left: auto;
}

.box__tip {
  margin: var(--nw-sp-3) 0 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}
</style>
