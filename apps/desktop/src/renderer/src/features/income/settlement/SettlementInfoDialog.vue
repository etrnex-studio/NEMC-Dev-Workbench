<script setup lang="ts">
/** 结算信息（data-income.md §5.5）：金额与发票方式、电子发票上传、确认提交；收款与实名信息不显示。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, useDialog, useMessage } from 'naive-ui'
import { Lock } from 'lucide-vue-next'
import AppDialog from '../../../components/base/AppDialog.vue'
import UploadSlot from '../../../components/domain/UploadSlot.vue'
import type { InvoiceUploadRef } from '../../../../../shared/dto/income'
import { useRequest } from '../../../composables/use-request'
import { formatCount, formatMonth, formatYuan } from '../format'
import { incomeApi } from '../income-api'
import { needsInvoice } from './settlement-rules'
import type { DetailTarget } from './use-settlement-actions'

const props = defineProps<{ target: DetailTarget | null; oversea: boolean }>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t } = useI18n()
const dialog = useDialog()
const message = useMessage()
const { run } = useRequest()

const invoice = ref<InvoiceUploadRef | null>(null)
const uploading = ref(false)
const submitting = ref(false)

const needInvoice = computed(() => (props.target ? needsInvoice(props.target.cell) : false))
const amount = (n: number | null): string => (n === null ? '-' : formatYuan(n))
const lines = computed(() => {
  const d = props.target?.detail
  if (!d) return []
  const method = d.invoiceMethod ? t(`income.methods.${d.invoiceMethod}`) : '-'
  return [
    t('income.info.diamonds', { n: d.totalDiamond === null ? '-' : formatCount(d.totalDiamond) }),
    t('income.info.income', { n: amount(d.income), m: amount(d.incentiveIncome ?? 0) }),
    t('income.info.tax', { n: amount(d.tax) }),
    ...(props.oversea ? [] : [t('income.info.taxIncome', { n: amount(d.taxIncome) })]),
    t('income.info.method', { m: method })
  ]
})

async function pick(): Promise<void> {
  uploading.value = true
  try {
    const uploaded = await run(() => incomeApi.uploadInvoice())
    if (uploaded) invoice.value = uploaded
  } finally {
    uploading.value = false
  }
}

async function send(): Promise<void> {
  const target = props.target
  if (!target) return
  submitting.value = true
  try {
    const invoiceIds = needInvoice.value && invoice.value ? [invoice.value.uploadId] : []
    const done = await run(
      () => incomeApi.apply({ id: target.cell.id, invoiceIds }),
      t('income.info.submitted')
    )
    if (done !== undefined) emit('done')
  } finally {
    submitting.value = false
  }
}

function submit(): void {
  const target = props.target
  if (!target) return
  if (needInvoice.value && !invoice.value)
    return void message.error(t('income.info.invoiceRequired'))
  dialog.warning({
    title: t('income.info.confirmTitle'),
    content: t('income.info.confirmContent', {
      month: formatMonth(target.month),
      platform: t(`income.settle.platforms.${target.platform}`)
    }),
    positiveText: t('income.info.submit'),
    negativeText: t('common.cancel'),
    onPositiveClick: () => void send()
  })
}

watch(
  () => props.target,
  () => (invoice.value = null)
)
</script>

<template>
  <AppDialog
    :show="target !== null"
    :title="t('income.info.title')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <div class="info">
      <p v-for="(line, index) in lines" :key="index" class="nw-rise" :style="{ '--i': index }">
        {{ line }}
      </p>
      <p class="info__private"><Lock :size="13" />{{ t('income.info.privateHint') }}</p>
      <div v-if="needInvoice" class="info__invoice">
        <div class="info__label">
          <span class="info__required">*</span>{{ t('income.info.invoiceLabel') }}
        </div>
        <UploadSlot
          kind="image"
          :file-name="invoice?.fileName ?? ''"
          :loading="uploading"
          @pick="pick"
          @remove="invoice = null"
        />
        <div class="info__rule">
          <span>{{ t('income.info.invoiceFormat') }}</span>
          <span>{{ t('income.info.invoiceSize') }}</span>
        </div>
      </div>
    </div>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="submitting" @click="submit">{{
          t('income.info.submit')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.info {
  display: grid;
  gap: var(--nw-sp-2);
}

.info p {
  margin: 0;
  line-height: 1.7;
}

.info__private {
  display: flex;
  align-items: flex-start;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.info__private svg {
  flex: none;
  margin-top: 4px;
}

.info__invoice {
  display: grid;
  gap: var(--nw-sp-2);
  margin-top: var(--nw-sp-2);
}

.info__label {
  font-weight: 600;
}

.info__required {
  margin-right: 2px;
  color: var(--nw-error);
}

.info__rule {
  display: grid;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
