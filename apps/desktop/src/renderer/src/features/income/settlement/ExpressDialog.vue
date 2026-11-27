<script setup lang="ts">
/** 提交快递单号（data-income.md §5.9）：8 到 20 位字母、数字或下划线，填写后无法更改，提交前确认。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NFormItem, NInput, useDialog } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'
import { useRequest } from '../../../composables/use-request'
import { incomeApi } from '../income-api'

const props = defineProps<{ incomeId: string | null }>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t } = useI18n()
const dialog = useDialog()
const { run } = useRequest()

const PATTERN = /^\w{8,20}$/
const value = ref('')
const touched = ref(false)
const sending = ref(false)
const invalid = computed(() => touched.value && !PATTERN.test(value.value.trim()))

async function send(id: string, expressId: string): Promise<void> {
  sending.value = true
  try {
    const done = await run(() => incomeApi.express(id, expressId), t('income.express.done'))
    if (done !== undefined) emit('done')
  } finally {
    sending.value = false
  }
}

function submit(): void {
  touched.value = true
  const id = props.incomeId
  const expressId = value.value.trim()
  if (!id || !PATTERN.test(expressId)) return
  dialog.warning({
    title: t('income.express.confirmTitle'),
    content: t('income.express.confirmContent', { id: expressId }),
    positiveText: t('income.common.submit'),
    negativeText: t('common.cancel'),
    onPositiveClick: () => void send(id, expressId)
  })
}

watch(
  () => props.incomeId,
  () => {
    value.value = ''
    touched.value = false
  }
)
</script>

<template>
  <AppDialog
    :show="incomeId !== null"
    :title="t('income.express.title')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <p class="hint">{{ t('income.express.hint') }}</p>
    <NFormItem
      :show-label="false"
      :validation-status="invalid ? 'error' : undefined"
      :feedback="invalid ? t('income.express.invalid') : ''"
    >
      <NInput
        v-model:value="value"
        :placeholder="t('income.express.placeholder')"
        maxlength="20"
        @blur="touched = true"
        @keydown.enter="submit"
      />
    </NFormItem>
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
.hint {
  margin: 0 0 var(--nw-sp-3);
  color: var(--nw-text-2);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
