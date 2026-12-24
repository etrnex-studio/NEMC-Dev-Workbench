<script setup lang="ts">
/** 开发包页顶部的更新提示：正式版与测试版采用统一卡片布局、双轨语义配色，并支持一键下载到工作台目录。 */
import { useI18n } from 'vue-i18n'
import { NButton, NTag } from 'naive-ui'
import { ArrowRight, FlaskConical, Package } from 'lucide-vue-next'
import type { DevPackTrack } from '../../../../../shared/dto/devpacks'
import type { DevPackNotice } from '../devpack-notices'

defineProps<{
  notices: readonly DevPackNotice[]
  busy: boolean
  downloading: boolean
}>()
const emit = defineEmits<{
  download: [version: string, track: DevPackTrack]
}>()
const { t } = useI18n()
</script>

<template>
  <div class="notices">
    <div
      v-for="notice in notices"
      :key="`${notice.kind}:${notice.version}`"
      class="notice-banner"
      :class="`is-${notice.kind}`"
    >
      <div class="notice-banner__head">
        <FlaskConical v-if="notice.kind === 'beta'" :size="17" class="notice-banner__icon" />
        <Package v-else :size="17" class="notice-banner__icon" />
        <NTag size="small" :bordered="false" :type="notice.kind === 'beta' ? 'info' : 'warning'">
          {{ t(`devpacks.channels.tracks.${notice.track}`) }}
        </NTag>
        <strong class="notice-banner__title">
          {{ t(`devpacks.notices.${notice.kind}.title`, { version: notice.version }) }}
        </strong>
      </div>
      <div class="notice-banner__body">
        <div class="notice-banner__copy">
          <div class="notice-banner__version">
            <template v-if="notice.fromVersion && notice.fromVersion !== notice.version">
              <span class="notice-banner__from">{{ notice.fromVersion }}</span>
              <ArrowRight :size="14" class="notice-banner__arrow" />
            </template>
            <span class="notice-banner__target">{{ notice.version }}</span>
          </div>
          <p class="notice-banner__desc">
            {{ t(`devpacks.notices.${notice.kind}.desc`, { version: notice.version }) }}
          </p>
        </div>
        <NButton
          size="medium"
          :type="notice.kind === 'beta' ? 'info' : 'primary'"
          :disabled="busy || downloading"
          @click="emit('download', notice.version, notice.track)"
        >
          {{ t('devpacks.actions.downloadVersion', { version: notice.version }) }}
        </NButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.notices {
  display: grid;
  gap: var(--nw-sp-2);
}

.notice-banner {
  --banner-accent: var(--nw-gold);
  --banner-soft: var(--nw-gold-soft);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-3) var(--nw-sp-4);
  border: 1px solid color-mix(in srgb, var(--banner-accent) 42%, var(--nw-border));
  border-left: 4px solid var(--banner-accent);
  border-radius: var(--nw-radius-md);
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--banner-soft) 88%, var(--nw-bg-panel)) 0%,
    var(--nw-bg-panel) 72%
  );
  min-width: 0;
}

.notice-banner.is-beta {
  --banner-accent: var(--nw-info);
  --banner-soft: var(--nw-info-soft);
}

.notice-banner__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.notice-banner__icon {
  color: var(--banner-accent);
  flex: none;
}

.notice-banner__title {
  font-size: var(--nw-fs-md);
  font-weight: 700;
  color: var(--nw-text);
  letter-spacing: 0.01em;
}

.notice-banner__body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  min-width: 0;
}

.notice-banner__copy {
  flex: 1 1 260px;
  display: grid;
  gap: 2px;
  min-width: 0;
}

.notice-banner__version {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--nw-sp-2);
  font-family: var(--nw-mono);
}

.notice-banner__from {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.notice-banner__arrow {
  align-self: center;
  color: var(--nw-text-3);
}

.notice-banner__target {
  font-size: 18px;
  font-weight: 700;
  color: var(--banner-accent);
  line-height: 1.25;
}

.notice-banner__desc {
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}
</style>
