<script setup lang="ts">
/** 画布框选截屏覆盖层：显示提示胶囊与虚线选框及实时尺寸徽标。 */
import { useI18n } from 'vue-i18n'
import type { LogicalRect } from './canvas-capture'

defineProps<{
  readonly captureMode: boolean
  readonly marqueeRect: LogicalRect | null
  readonly marqueeTag: string
  readonly zoom: number
}>()
const { t } = useI18n()
</script>

<template>
  <div v-if="captureMode" class="capture-banner">
    {{ t('studioEditor.agentChat.captureBanner') }}
  </div>
  <div
    v-if="marqueeRect"
    class="marquee"
    :style="{
      left: `${marqueeRect.x * zoom}px`,
      top: `${marqueeRect.y * zoom}px`,
      width: `${marqueeRect.w * zoom}px`,
      height: `${marqueeRect.h * zoom}px`
    }"
  >
    <span class="marquee__tag">{{ marqueeTag }}</span>
  </div>
</template>

<style scoped>
.capture-banner {
  position: absolute;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 10px;
  border: 1px solid var(--nw-primary);
  border-radius: 999px;
  background: color-mix(in srgb, var(--nw-bg-overlay) 92%, transparent);
  color: var(--nw-text);
  font-size: var(--nw-fs-xs);
  white-space: nowrap;
  pointer-events: none;
  z-index: 4;
}

.marquee {
  position: absolute;
  border: 1.5px dashed var(--nw-primary);
  background: color-mix(in srgb, var(--nw-primary) 16%, transparent);
  pointer-events: none;
  z-index: 5;
}

.marquee__tag {
  position: absolute;
  right: 0;
  bottom: -20px;
  padding: 1px 6px;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-primary);
  color: var(--nw-on-primary);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  font-weight: 600;
  white-space: nowrap;
}
</style>
