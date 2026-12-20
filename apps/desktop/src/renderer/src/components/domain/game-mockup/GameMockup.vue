<script setup lang="ts">
/** 游戏画面示意：底图加若干区域，区域内容由同名插槽提供；字号随宽度缩放。 */
import { computed, useSlots } from 'vue'
import { useI18n } from 'vue-i18n'
import { MOCKUP_COLORS } from '../../../theme/tokens'
import { GAME_MOCKUPS, type MockupArea, type MockupRect, type MockupScene } from './game-mockups'

const props = defineProps<{ scene: MockupScene }>()
const slots = useSlots()
const { t } = useI18n()
const spec = computed(() => GAME_MOCKUPS[props.scene])
const areas = computed(() =>
  (Object.entries(spec.value.areas) as [MockupArea, MockupRect][]).filter(([name]) => slots[name])
)
const place = (r: MockupRect) => ({
  left: `${r.left}%`,
  top: `${r.top}%`,
  width: `${r.width}%`,
  height: `${r.height}%`
})
const colors = { '--mockup-backdrop': MOCKUP_COLORS.backdrop, '--mockup-slot': MOCKUP_COLORS.slot }
</script>

<template>
  <div class="mockup" :style="colors">
    <img :src="spec.background" alt="" class="mockup__bg" draggable="false" />
    <div v-for="[name, rect] in areas" :key="name" class="mockup__area" :style="place(rect)">
      <slot :name="name" />
    </div>
    <span class="mockup__badge">{{ t('gameMockup.badge') }}</span>
  </div>
</template>

<style scoped>
.mockup {
  position: relative;
  container-type: inline-size;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: var(--nw-radius-md);
  background: var(--mockup-backdrop);
}

.mockup__bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  user-select: none;
}

.mockup__area {
  position: absolute;
  overflow: hidden;
  background: var(--mockup-slot);
  /* 1:1 对照官方网页端详情预览：1920px 底图正文 24px（1.25cqw）、行高 36px（1.5）；必须在 container 子元素声明 cqw */
  font-size: 1.25cqw;
  line-height: 1.5;
}

.mockup__badge {
  position: absolute;
  bottom: var(--nw-sp-2);
  left: var(--nw-sp-2);
  padding: 1px var(--nw-sp-2);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-scrim);
  color: var(--nw-text-2);
  font-size: var(--nw-fs-xs);
  line-height: 1.6;
}
</style>
