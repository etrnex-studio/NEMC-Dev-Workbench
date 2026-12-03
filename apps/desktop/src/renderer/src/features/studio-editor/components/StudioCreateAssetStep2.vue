<script setup lang="ts">
/** 新建资产向导第 2 步：文件名、命名空间输入与目标生成路径预览。 */
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { NInput } from 'naive-ui'
import type { CreateAssetTemplateItem } from './create-asset-templates'

const props = defineProps<{
  readonly template: CreateAssetTemplateItem
  readonly icon: Component
  readonly fileName: string
  readonly namespace: string
}>()

const emit = defineEmits<{
  'update:fileName': [value: string]
  'update:namespace': [value: string]
  submit: []
}>()

const { t } = useI18n()

const previewTarget = computed(() => {
  const clean = props.fileName.trim().replace(/\.(json|py)$/i, '') || 'untitled'
  return `${props.template.dirHint}${clean}${props.template.ext}`
})
</script>

<template>
  <div class="wizard-config">
    <div class="config__banner">
      <component :is="icon" :size="18" class="config__ico" />
      <div>
        <div class="config__title">{{ t(template.titleKey) }}</div>
        <div class="config__sub">{{ t(template.summaryKey) }}</div>
      </div>
    </div>

    <div class="config__field">
      <label>{{ t('studioEditor.createWizard.fileName') }}</label>
      <NInput
        :value="fileName"
        size="small"
        autofocus
        :placeholder="t('studioEditor.createWizard.fileNamePlaceholder')"
        @update:value="(v) => emit('update:fileName', v)"
        @keyup.enter="emit('submit')"
      />
    </div>

    <div v-if="template.isUi" class="config__field">
      <label>{{ t('studioEditor.createWizard.namespace') }}</label>
      <NInput
        :value="namespace"
        size="small"
        :placeholder="t('studioEditor.createWizard.namespacePlaceholder')"
        @update:value="(v) => emit('update:namespace', v)"
        @keyup.enter="emit('submit')"
      />
    </div>

    <div class="config__preview">
      <span>{{ t('studioEditor.createWizard.previewPath') }}</span>
      <code>{{ previewTarget }}</code>
    </div>
  </div>
</template>

<style scoped>
.wizard-config {
  display: flex;
  flex-direction: column;
  gap: var(--nw-sp-3);
  min-height: 220px;
}
.config__banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-raised);
  border: 1px solid var(--nw-border);
}
.config__ico {
  color: var(--nw-primary);
  flex-shrink: 0;
}
.config__title {
  font-size: var(--nw-fs-sm);
  font-weight: 600;
}
.config__sub {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
.config__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.config__field label {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
}
.config__preview {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
.config__preview code {
  font-family: var(--nw-mono);
  color: var(--nw-text-2);
  background: var(--nw-bg-raised);
  padding: 4px 8px;
  border-radius: var(--nw-radius-sm);
}
</style>
