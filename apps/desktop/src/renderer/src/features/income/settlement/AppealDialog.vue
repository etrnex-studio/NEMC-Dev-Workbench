<script setup lang="ts">
/** 收益申诉（data-income.md §5.6）：原因与至少 8 个字符的详细描述；提交前确认，转入平台人工处理。 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NForm,
  NFormItem,
  NInput,
  NSelect,
  useDialog,
  type FormInst,
  type FormRules
} from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'
import type { AppealReason } from '../../../../../shared/dto/income'
import { useRequest } from '../../../composables/use-request'
import { incomeApi } from '../income-api'

const props = defineProps<{ incomeId: string | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const dialog = useDialog()
const { run } = useRequest()

const REASONS: readonly AppealReason[] = ['abnormalFlow', 'wrongCard', 'bankChange']
const form = reactive<{ reason: AppealReason; detail: string }>({
  reason: 'abnormalFlow',
  detail: ''
})
const formRef = ref<FormInst | null>(null)
const sending = ref(false)

const options = computed(() =>
  REASONS.map((r) => ({ label: t(`income.appeal.reasons.${r}`), value: r }))
)
const rules = computed<FormRules>(() => ({
  detail: [
    { required: true, message: t('income.appeal.detailRequired'), trigger: 'blur' },
    { min: 8, message: t('income.appeal.detailMin'), trigger: 'blur' }
  ]
}))

async function send(id: string): Promise<void> {
  sending.value = true
  try {
    const done = await run(() => incomeApi.appeal({ id, ...form }))
    if (done === undefined) return
    emit('close')
    dialog.success({
      title: t('income.appeal.doneTitle'),
      content: t('income.appeal.doneContent'),
      positiveText: t('income.common.confirm')
    })
  } finally {
    sending.value = false
  }
}

async function submit(): Promise<void> {
  const id = props.incomeId
  if (!id) return
  try {
    await formRef.value?.validate()
  } catch {
    // 校验未通过：表单项已显示错误
    return
  }
  dialog.warning({
    title: t('income.appeal.confirmTitle'),
    content: t('income.appeal.confirmContent'),
    positiveText: t('income.common.submit'),
    negativeText: t('common.cancel'),
    onPositiveClick: () => void send(id)
  })
}

watch(
  () => props.incomeId,
  (id) => {
    if (id) Object.assign(form, { reason: 'abnormalFlow', detail: '' })
  }
)
</script>

<template>
  <AppDialog
    :show="incomeId !== null"
    :title="t('income.appeal.title')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <NForm ref="formRef" :model="form" :rules="rules" label-placement="top">
      <NFormItem :label="t('income.appeal.reason')" path="reason">
        <NSelect v-model:value="form.reason" :options="options" />
      </NFormItem>
      <NFormItem :label="t('income.appeal.detail')" path="detail">
        <NInput v-model:value="form.detail" type="textarea" :rows="6" maxlength="2000" show-count />
      </NFormItem>
    </NForm>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="sending" @click="submit">{{
          t('income.common.submit')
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
