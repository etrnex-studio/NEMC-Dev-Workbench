<script setup lang="ts">
/** 开发者激励计划服务协议：进入激励活动前需要同意；不能点遮罩关闭，正文由主进程转成纯文本。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NSpin } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'
import { useLoader, useRequest } from '../../../composables/use-request'
import { incentiveApi } from '../incentive-api'

const props = defineProps<{ show: boolean }>()
const emit = defineEmits<{ done: [agreed: boolean] }>()
const { t } = useI18n()
const { run } = useRequest()
const text = useLoader(() => incentiveApi.agreement())
const failed = ref(false)
const sending = ref(false)

async function answer(agree: boolean): Promise<void> {
  sending.value = true
  try {
    const sent = (await run(() => incentiveApi.answerAgreement(agree))) !== undefined
    // 不同意时无论上报是否成功都关闭，避免真实账号下写操作被拒绝后无法离开
    if (sent || !agree) emit('done', sent && agree)
  } finally {
    sending.value = false
  }
}

watch(
  () => props.show,
  async (show) => {
    if (show) failed.value = !(await text.load())
  },
  { immediate: true }
)
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('incentive.agreement.title')"
    size="lg"
    :mask-closable="false"
    :closable="failed"
    @close="emit('done', false)"
  >
    <NSpin :show="text.loading.value">
      <pre v-if="failed" class="agreement is-failed">{{ t('incentive.agreement.loadFailed') }}</pre>
      <pre v-else class="agreement">{{
        text.data.value?.text ?? t('incentive.agreement.loading')
      }}</pre>
    </NSpin>
    <template #action>
      <div class="actions">
        <NButton :disabled="sending" @click="answer(false)">{{
          t('incentive.agreement.disagree')
        }}</NButton>
        <NButton type="primary" :loading="sending" :disabled="failed" @click="answer(true)">{{
          t('incentive.agreement.agree')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.agreement {
  min-height: 120px;
  margin: 0;
  white-space: pre-wrap;
  font-family: inherit;
  color: var(--nw-text-2);
}

.agreement.is-failed {
  color: var(--nw-error);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
