<script setup lang="ts">
/** 首次使用时确认资源库的位置：使用建议的位置，或经系统对话框另选。 */
import { useI18n } from 'vue-i18n'
import { NButton, NCard } from 'naive-ui'
import { FolderOpen, HardDrive } from 'lucide-vue-next'

defineProps<{ path: string; busy: boolean }>()
const emit = defineEmits<{ confirm: []; choose: [] }>()
const { t } = useI18n()

const TIPS = ['tipDisk', 'tipInstall', 'tipExternal'] as const
</script>

<template>
  <NCard class="setup nw-rise">
    <div class="setup__body">
      <span class="setup__icon"><HardDrive :size="22" /></span>
      <div class="setup__main">
        <h2 class="setup__title">{{ t('projects.library.title') }}</h2>
        <p class="setup__intro">{{ t('projects.library.intro') }}</p>
        <ul class="setup__tips">
          <li v-for="tip in TIPS" :key="tip">{{ t(`projects.library.${tip}`) }}</li>
        </ul>
        <div class="setup__label">{{ t('projects.library.suggested') }}</div>
        <div class="setup__path">{{ path }}</div>
        <div class="setup__actions">
          <NButton type="primary" :loading="busy" @click="emit('confirm')">
            {{ t('projects.library.useThis') }}
          </NButton>
          <NButton :disabled="busy" @click="emit('choose')">
            <template #icon><FolderOpen :size="14" /></template>
            {{ t('projects.library.chooseOther') }}
          </NButton>
        </div>
      </div>
    </div>
  </NCard>
</template>

<style scoped>
.setup {
  max-width: 760px;
  margin: 0 auto;
}

.setup__body {
  display: flex;
  gap: var(--nw-sp-4);
}

.setup__icon {
  width: 44px;
  height: 44px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: var(--nw-radius-lg);
  background: var(--nw-primary-soft);
  color: var(--nw-primary-hover);
}

.setup__main {
  display: grid;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.setup__title {
  margin: 0;
  font-size: var(--nw-fs-lg);
  font-weight: 600;
}

.setup__intro {
  margin: 0;
  color: var(--nw-text-2);
}

.setup__tips {
  display: grid;
  gap: var(--nw-sp-1);
  margin: 0;
  padding-left: var(--nw-sp-5);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.setup__label {
  margin-top: var(--nw-sp-2);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.setup__path {
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-base);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  overflow-wrap: anywhere;
}

.setup__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
  margin-top: var(--nw-sp-2);
}
</style>
