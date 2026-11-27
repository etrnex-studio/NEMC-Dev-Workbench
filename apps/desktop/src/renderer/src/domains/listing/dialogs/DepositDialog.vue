<script setup lang="ts">
/** 缴纳押金：上架时保证金不足，金额来自平台的失败响应；工作台只创建订单（components.md §4.3.13）。 */
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'
import type { DepositState } from '../actions/use-listing-dialogs'

defineProps<{ state: DepositState | null; busy: boolean }>()
const emit = defineEmits<{ close: []; pay: [state: DepositState] }>()
const { t } = useI18n()
</script>

<template>
  <AppDialog
    :show="state !== null"
    :title="t('listing.dialogs.deposit.title')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <div class="deposit">
      <p class="deposit__intro">{{ t('listing.dialogs.deposit.intro') }}</p>
      <p>{{ t('listing.dialogs.deposit.amountLabel') }}</p>
      <strong class="deposit__amount">{{
        t('listing.dialogs.deposit.amount', { n: state?.amount ?? 0 })
      }}</strong>
    </div>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="busy" @click="state && emit('pay', state)">{{
          t('listing.dialogs.deposit.pay')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.deposit {
  display: grid;
  gap: var(--nw-sp-2);
}

.deposit p {
  margin: 0;
}

.deposit__intro {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
}

.deposit__amount {
  font-size: var(--nw-fs-lg);
  color: var(--nw-warning);
  font-variant-numeric: tabular-nums;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
