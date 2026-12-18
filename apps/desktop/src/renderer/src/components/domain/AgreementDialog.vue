<script setup lang="ts">
/** 服务协议确认弹窗：不能点遮罩关闭，固定最大高度可滚动，供激励计划与收益结算共用。 */
import { NButton, NSpin } from 'naive-ui'
import AppDialog from '../base/AppDialog.vue'

defineProps<{
  show: boolean
  title: string
  text: string | null
  loading: boolean
  failed: boolean
  sending: boolean
  loadingText: string
  failedText: string
  disagreeText: string
  agreeText: string
}>()

const emit = defineEmits<{
  close: []
  answer: [agree: boolean]
}>()
</script>

<template>
  <AppDialog
    :show="show"
    :title="title"
    size="lg"
    :mask-closable="false"
    :closable="failed"
    @close="emit('close')"
  >
    <NSpin :show="loading">
      <pre v-if="failed" class="agreement is-failed nw-selectable">{{ failedText }}</pre>
      <pre v-else class="agreement nw-selectable">{{ text ?? loadingText }}</pre>
    </NSpin>
    <template #action>
      <div class="actions">
        <NButton :disabled="sending" @click="emit('answer', false)">{{ disagreeText }}</NButton>
        <NButton type="primary" :loading="sending" :disabled="failed" @click="emit('answer', true)">
          {{ agreeText }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.agreement {
  min-height: 120px;
  max-height: 55vh;
  overflow: auto;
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
