<script setup lang="ts">
/** 批量赠送的订单明细与验证码支付两个弹窗。 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NInput, NTag, type DataTableColumns } from 'naive-ui'
import { h } from 'vue'
import type { BatchGiftDetail } from '../../../../../shared/dto/marketing'
import { useLoader, useRequest } from '../../../composables/use-request'
import { batchGiftApi } from './batch-gift-api'
import AppDialog from '../../../components/base/AppDialog.vue'
import { tableScrollX } from '../../../components/base/table-width'

type Line = BatchGiftDetail['lines'][number]

const props = defineProps<{ detailId: string | null; payId: string | null; demo: boolean }>()
const emit = defineEmits<{ closeDetail: []; closePay: []; paid: [] }>()
const { t } = useI18n()
const { run } = useRequest()

const detail = useLoader(() =>
  props.detailId
    ? batchGiftApi.detail(props.detailId)
    : Promise.resolve({ kind: 'ok' as const, value: null })
)
const LINE_TYPE: Partial<Record<Line['status'], 'success' | 'warning' | 'error'>> = {
  success: 'success',
  alreadyOwned: 'warning',
  timeout: 'warning',
  failed: 'error',
  uidNotFound: 'error'
}
const columns = computed<DataTableColumns<Line>>(() => [
  { title: t('marketing.batchGift.line.uid'), key: 'playerUid' },
  { title: t('marketing.batchGift.line.itemId'), key: 'itemId' },
  { title: t('marketing.batchGift.line.itemName'), key: 'itemName' },
  { title: t('marketing.batchGift.line.price'), key: 'price' },
  {
    title: t('marketing.batchGift.line.discount'),
    key: 'discount',
    render: (l) => `${l.discount}%`
  },
  { title: t('marketing.batchGift.line.finalPrice'), key: 'finalPrice' },
  {
    title: t('marketing.batchGift.line.status'),
    key: 'status',
    render: (l) =>
      h(NTag, { size: 'small', bordered: false, type: LINE_TYPE[l.status] ?? 'default' }, () =>
        t(`marketing.batchGift.lineStatus.${l.status}`)
      )
  },
  { title: t('marketing.batchGift.line.failReason'), key: 'failReason' }
])

const code = ref('')
const cooldown = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

function startCooldown(): void {
  cooldown.value = 60
  clearInterval(timer)
  timer = setInterval(() => {
    cooldown.value -= 1
    if (cooldown.value <= 0) clearInterval(timer)
  }, 1000)
}

async function resend(): Promise<void> {
  const id = props.payId
  if (
    id &&
    (await run(() => batchGiftApi.sendCode(id), t('marketing.batchGift.codeSent'))) !== undefined
  )
    startCooldown()
}

async function pay(): Promise<void> {
  const id = props.payId
  if (!id) return
  if (
    (await run(() => batchGiftApi.pay(id, code.value), t('marketing.batchGift.paid'))) !== undefined
  )
    emit('paid')
}

watch(
  () => props.detailId,
  (id) => id && void detail.load()
)
watch(
  () => props.payId,
  (id) => {
    code.value = ''
    if (id) startCooldown()
  }
)
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <AppDialog
    :show="detailId !== null"
    :title="t('marketing.batchGift.detailTitle', { id: detailId ?? '' })"
    size="xl"
    @close="emit('closeDetail')"
  >
    <NDataTable
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="[...(detail.data.value?.lines ?? [])]"
      :loading="detail.loading.value"
      :max-height="420"
      virtual-scroll
      size="small"
    />
  </AppDialog>

  <AppDialog
    :show="payId !== null"
    :title="t('marketing.batchGift.codeTitle')"
    size="sm"
    :mask-closable="false"
    @close="emit('closePay')"
  >
    <div class="pay">
      <p>{{ t('marketing.batchGift.codeSentTo') }}</p>
      <p v-if="demo" class="pay__demo">{{ t('marketing.batchGift.demoCode') }}</p>
      <NInput
        v-model:value="code"
        :maxlength="6"
        :allow-input="(v: string) => /^\d*$/.test(v)"
        :placeholder="t('marketing.batchGift.codePlaceholder')"
      />
      <NButton text type="primary" :disabled="cooldown > 0" @click="resend">{{
        cooldown > 0
          ? t('marketing.batchGift.resendIn', { seconds: cooldown })
          : t('marketing.batchGift.resend')
      }}</NButton>
    </div>
    <template #action>
      <div class="actions">
        <NButton @click="emit('closePay')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="code.length !== 6" @click="pay">{{
          t('marketing.common.confirm')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.pay {
  display: grid;
  gap: var(--nw-sp-2);
}

.pay p {
  margin: 0;
  color: var(--nw-text-2);
}

.pay__demo {
  font-size: var(--nw-fs-sm);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
