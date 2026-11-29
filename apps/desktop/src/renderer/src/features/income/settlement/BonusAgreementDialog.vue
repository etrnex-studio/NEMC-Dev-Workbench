<script setup lang="ts">
/** 开发者激励计划服务协议：结算前必须同意或拒绝；正文由主进程转成纯文本。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseAgreementDialog from '../../../components/domain/AgreementDialog.vue'
import { useLoader, useRequest } from '../../../composables/use-request'
import { incomeApi } from '../income-api'

const props = defineProps<{ show: boolean }>()
const emit = defineEmits<{ done: [agreed: boolean] }>()
const { t } = useI18n()
const { run } = useRequest()
const text = useLoader(() => incomeApi.agreement())
const sending = ref(false)

async function answer(agree: boolean): Promise<void> {
  sending.value = true
  try {
    const sent = (await run(() => incomeApi.answerAgreement(agree))) !== undefined
    // 不同意时无论上报是否成功都关闭，避免真实账号下写操作被拒绝后无法离开
    if (sent || !agree) emit('done', sent && agree)
  } finally {
    sending.value = false
  }
}

watch(
  () => props.show,
  (show) => {
    if (show) void text.load()
  },
  { immediate: true }
)
</script>

<template>
  <BaseAgreementDialog
    :show="show"
    :title="t('income.agreement.title')"
    :text="text.data.value?.text ?? null"
    :loading="text.loading.value"
    :failed="text.failed.value"
    :sending="sending"
    :loading-text="t('income.agreement.loading')"
    :failed-text="t('income.agreement.loadFailed')"
    :disagree-text="t('income.agreement.disagree')"
    :agree-text="t('income.agreement.agree')"
    @close="emit('done', false)"
    @answer="answer"
  />
</template>
