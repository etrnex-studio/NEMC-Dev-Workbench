<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NTag } from 'naive-ui'
import { ExternalLink } from 'lucide-vue-next'
import type { LicenseEntry } from '../../../../../shared/dto/app'
import AppDialog from '../../../components/base/AppDialog.vue'

const props = defineProps<{ entry: LicenseEntry | null }>()
const emit = defineEmits<{ close: []; open: [url: string] }>()
const { t } = useI18n()

const title = computed(() =>
  props.entry ? [props.entry.name, props.entry.version].filter(Boolean).join(' ') : ''
)
</script>

<template>
  <AppDialog :show="entry !== null" :title="title" size="lg" @close="emit('close')">
    <template v-if="entry">
      <NTag size="small">{{ entry.license }}</NTag>
      <pre class="license-modal__text nw-selectable">{{
        entry.text ?? t('settings.about.noText')
      }}</pre>
    </template>
    <template #footer>
      <div class="license-modal__footer">
        <NButton v-if="entry?.repository" size="small" @click="emit('open', entry.repository)">
          <template #icon><ExternalLink :size="14" /></template>
          {{ t('settings.about.repository') }}
        </NButton>
        <NButton size="small" type="primary" @click="emit('close')">{{
          t('common.close')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.license-modal__text {
  max-height: 55vh;
  margin: var(--nw-sp-3) 0 0;
  padding: var(--nw-sp-3);
  overflow: auto;
  white-space: pre-wrap;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-base);
  color: var(--nw-text-2);
  font: var(--nw-fs-sm) / 1.6 var(--nw-mono);
}

.license-modal__footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
