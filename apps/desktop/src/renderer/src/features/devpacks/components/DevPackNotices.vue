<script setup lang="ts">
/** 开发包页顶部的更新提示：需要下载、更新未完成、正在下载、已下载更新的版本；下载与更新都在 MC Studio 中进行。 */
import { useI18n } from 'vue-i18n'
import { NAlert, NButton } from 'naive-ui'
import type { DevPackVersion } from '../../../../../shared/dto/devpacks'
import type { DevPackNotice } from '../devpack-notices'

defineProps<{ notices: readonly DevPackNotice[]; studioAvailable: boolean; busy: boolean }>()
const emit = defineEmits<{ openStudio: []; setDefault: [version: DevPackVersion] }>()
const { t } = useI18n()

const TYPES = {
  official: 'warning',
  updating: 'warning',
  downloading: 'info',
  newer: 'info'
} as const
</script>

<template>
  <div class="notices">
    <NAlert
      v-for="notice in notices"
      :key="`${notice.kind}:${notice.version}`"
      :type="TYPES[notice.kind]"
      :title="t(`devpacks.notices.${notice.kind}.title`, { version: notice.version })"
    >
      <div class="notice__body">
        <span>{{ t(`devpacks.notices.${notice.kind}.desc`, { version: notice.version }) }}</span>
        <NButton
          v-if="notice.kind === 'newer'"
          size="small"
          :disabled="busy"
          @click="emit('setDefault', notice.target)"
        >
          {{ t('devpacks.actions.useVersion', { version: notice.version }) }}
        </NButton>
        <NButton
          v-else-if="notice.kind !== 'downloading'"
          size="small"
          :disabled="!studioAvailable"
          @click="emit('openStudio')"
        >
          {{ t('devpacks.actions.openStudio') }}
        </NButton>
      </div>
    </NAlert>
  </div>
</template>

<style scoped>
.notices {
  display: grid;
  gap: var(--nw-sp-2);
}

.notice__body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}
</style>
