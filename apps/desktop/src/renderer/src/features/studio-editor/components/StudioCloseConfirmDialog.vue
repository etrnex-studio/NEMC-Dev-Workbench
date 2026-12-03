<script setup lang="ts">
/** 编辑器窗口关闭前仍有未保存标签页时弹出：复用统一 AppDialog，支持保存并关闭、放弃并关闭或取消。 */
import { useI18n } from 'vue-i18n'
import { NAlert, NButton } from 'naive-ui'
import type { EditorCloseDecision } from '../../../../../shared/dto/studio-editor'
import AppDialog from '../../../components/base/AppDialog.vue'

const props = defineProps<{
  readonly show: boolean
  readonly dirtyCount: number
  readonly busy: boolean
}>()
const emit = defineEmits<{ decide: [action: EditorCloseDecision | 'cancel'] }>()
const { t } = useI18n()

function decide(action: EditorCloseDecision | 'cancel'): void {
  if (!props.busy) emit('decide', action)
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('studioEditor.closeConfirm.title')"
    size="sm"
    :mask-closable="false"
    :closable="!busy"
    @close="decide('cancel')"
  >
    <div class="body">
      <NAlert type="warning" :show-icon="true">
        {{ t('studioEditor.closeConfirm.message', { n: dirtyCount }) }}
      </NAlert>
      <p>{{ t('studioEditor.closeConfirm.detail') }}</p>
    </div>
    <template #action>
      <div class="actions">
        <NButton :disabled="busy" @click="decide('cancel')">{{ t('common.cancel') }}</NButton>
        <NButton :disabled="busy" @click="decide('discard-and-close')">
          {{ t('studioEditor.closeConfirm.discardAndClose') }}
        </NButton>
        <NButton type="primary" :loading="busy" @click="decide('save-and-close')">
          {{ t('studioEditor.closeConfirm.saveAndClose') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.body {
  display: grid;
  gap: var(--nw-sp-3);
}
.body p {
  margin: 0;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
