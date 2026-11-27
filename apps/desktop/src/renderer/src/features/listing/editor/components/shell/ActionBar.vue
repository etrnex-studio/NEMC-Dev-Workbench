<script setup lang="ts">
/** 侧栏底部的操作区：返回、保存草稿（主按钮）、提交审核；填写过且有待完善项时显示项数。 */
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { ArrowLeft } from 'lucide-vue-next'
import { useEditorState } from '../../composables/use-editor-state'

defineProps<{ busy: 'save' | 'submit' | null }>()
const emit = defineEmits<{ back: []; save: []; submit: [] }>()
const { t } = useI18n()
const { touched, issues } = useEditorState()
</script>

<template>
  <div class="actions">
    <Transition name="nw-fade">
      <span v-if="touched && issues.length" class="actions__issues">{{
        t('editor.actions.issues', { count: issues.length })
      }}</span>
    </Transition>
    <NButton block secondary class="nw-pressable" @click="emit('back')">
      <template #icon><ArrowLeft :size="14" /></template>
      {{ t('editor.actions.back') }}
    </NButton>
    <NButton
      block
      type="primary"
      class="nw-pressable"
      :loading="busy === 'save'"
      :disabled="busy === 'submit'"
      @click="emit('save')"
    >
      {{ t('editor.actions.save') }}
    </NButton>
    <NButton
      block
      class="nw-pressable"
      :loading="busy === 'submit'"
      :disabled="busy === 'save'"
      @click="emit('submit')"
    >
      {{ t('editor.actions.submit') }}
    </NButton>
  </div>
</template>

<style scoped>
.actions {
  display: grid;
  gap: var(--nw-sp-2);
  padding-top: var(--nw-sp-3);
  border-top: 1px solid var(--nw-border);
}

.actions__issues {
  font-size: var(--nw-fs-sm);
  color: var(--nw-error);
}
</style>
