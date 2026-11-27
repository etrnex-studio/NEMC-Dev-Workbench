<script setup lang="ts">
/** 申请发票：提交后不能修改，所以提交前要再确认一次。 */
import { computed, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NForm, NFormItem, NInput, NRadioButton, NRadioGroup, useDialog } from 'naive-ui'
import type { InvoiceInput } from '../../../../../shared/dto/marketing'
import { useRequest } from '../../../composables/use-request'
import { promotionApi } from './promotion-api'
import AppDialog from '../../../components/base/AppDialog.vue'

const props = defineProps<{ applicationId: string | null }>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t } = useI18n()
const dialog = useDialog()
const { run } = useRequest()

const empty = () => ({
  titleType: 'individual' as InvoiceInput['titleType'],
  kind: 'ordinary' as InvoiceInput['kind'],
  title: '',
  taxpayerId: '',
  receiver: '',
  receiverPhone: '',
  receiverAddress: '',
  address: '',
  phone: '',
  bankAccount: '',
  bank: ''
})
const form = reactive(empty())
const special = computed(() => form.kind === 'special')
const complete = computed(() => {
  const base = [form.title, form.receiver, form.receiverPhone, form.receiverAddress]
  const company = special.value
    ? [form.taxpayerId, form.address, form.phone, form.bankAccount, form.bank]
    : []
  return [...base, ...company].every((v) => v.trim())
})

function submit(): void {
  const id = props.applicationId
  if (!id) return
  const { address, phone, bankAccount, bank, ...rest } = form
  const invoice: InvoiceInput = {
    ...rest,
    ...(special.value ? { company: { address, phone, bankAccount, bank } } : {})
  }
  dialog.warning({
    title: t('marketing.promotion.invoice.title'),
    content: t('marketing.promotion.invoice.confirm'),
    positiveText: t('marketing.common.confirm'),
    negativeText: t('common.cancel'),
    onPositiveClick: async () => {
      if (
        (await run(
          () => promotionApi.applyInvoice(id, invoice),
          t('marketing.promotion.form.submitted')
        )) !== undefined
      )
        emit('done')
    }
  })
}

watch(
  () => props.applicationId,
  () => Object.assign(form, empty())
)
</script>

<template>
  <AppDialog
    :show="applicationId !== null"
    :title="t('marketing.promotion.invoice.title')"
    size="md"
    @close="emit('close')"
  >
    <NForm label-placement="left" label-width="auto" size="small">
      <NFormItem :label="t('marketing.promotion.invoice.titleType')">
        <NRadioGroup v-model:value="form.titleType">
          <NRadioButton value="individual">{{
            t('marketing.promotion.invoice.individual')
          }}</NRadioButton>
          <NRadioButton value="company">{{
            t('marketing.promotion.invoice.company')
          }}</NRadioButton>
        </NRadioGroup>
      </NFormItem>
      <NFormItem :label="t('marketing.promotion.invoice.kind')">
        <NRadioGroup v-model:value="form.kind">
          <NRadioButton value="ordinary">{{
            t('marketing.promotion.invoice.ordinary')
          }}</NRadioButton>
          <NRadioButton value="special">{{
            t('marketing.promotion.invoice.special')
          }}</NRadioButton>
        </NRadioGroup>
      </NFormItem>
      <NFormItem :label="t('marketing.promotion.invoice.invoiceTitle')"
        ><NInput v-model:value="form.title"
      /></NFormItem>
      <NFormItem :label="t('marketing.promotion.invoice.taxpayerId')"
        ><NInput v-model:value="form.taxpayerId"
      /></NFormItem>
      <template v-if="special">
        <NFormItem :label="t('marketing.promotion.invoice.address')"
          ><NInput v-model:value="form.address"
        /></NFormItem>
        <NFormItem :label="t('marketing.promotion.invoice.phone')"
          ><NInput v-model:value="form.phone"
        /></NFormItem>
        <NFormItem :label="t('marketing.promotion.invoice.bank')"
          ><NInput v-model:value="form.bank"
        /></NFormItem>
        <NFormItem :label="t('marketing.promotion.invoice.bankAccount')"
          ><NInput v-model:value="form.bankAccount"
        /></NFormItem>
      </template>
      <NFormItem :label="t('marketing.promotion.invoice.receiver')"
        ><NInput v-model:value="form.receiver"
      /></NFormItem>
      <NFormItem :label="t('marketing.promotion.invoice.receiverPhone')"
        ><NInput v-model:value="form.receiverPhone"
      /></NFormItem>
      <NFormItem :label="t('marketing.promotion.invoice.receiverAddress')"
        ><NInput v-model:value="form.receiverAddress"
      /></NFormItem>
    </NForm>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="!complete" @click="submit">{{
          t('marketing.common.submit')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
