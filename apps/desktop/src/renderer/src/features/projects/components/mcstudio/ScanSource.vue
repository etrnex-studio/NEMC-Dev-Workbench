<script setup lang="ts">
/** 扫描来源：官方工作站的下载目录与检测方式，可以另选目录或重新扫描。 */
import { useI18n } from 'vue-i18n'
import { NButton, NCard } from 'naive-ui'
import { FolderOpen, RefreshCw } from 'lucide-vue-next'
import type { McStudioScanView } from '../../../../../../shared/dto/projects'

defineProps<{ scan: McStudioScanView; scanning: boolean }>()
const emit = defineEmits<{ choose: []; rescan: [] }>()
const { t } = useI18n()
</script>

<template>
  <NCard size="small" class="source">
    <div class="source__body">
      <div class="source__main">
        <span class="source__label">{{ t('projects.mcstudio.root') }}</span>
        <span class="source__path">{{ scan.root }}</span>
      </div>
      <span class="source__detected">
        {{ t(`projects.mcstudio.detectedBy.${scan.detectedBy}`) }}
      </span>
      <div class="source__actions">
        <NButton size="small" :loading="scanning" @click="emit('rescan')">
          <template #icon><RefreshCw :size="14" /></template>
          {{ t('projects.mcstudio.rescan') }}
        </NButton>
        <NButton size="small" :disabled="scanning" @click="emit('choose')">
          <template #icon><FolderOpen :size="14" /></template>
          {{ t('projects.mcstudio.choose') }}
        </NButton>
      </div>
    </div>
  </NCard>
</template>

<style scoped>
.source__body {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--nw-sp-3);
}

.source__main {
  flex: 1;
  display: grid;
  gap: 2px;
  min-width: 0;
}

.source__label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.source__path {
  font-family: var(--nw-mono);
  overflow-wrap: anywhere;
}

.source__detected {
  flex: none;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.source__actions {
  display: flex;
  gap: var(--nw-sp-2);
}
</style>
