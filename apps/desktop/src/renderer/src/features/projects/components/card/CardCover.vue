<script setup lang="ts">
/**
 * 卡片背景与封面：有背景图时铺满背景图，否则用封面效果（封面主色或预设渐变色的径向光晕）。
 * 封面居中浮在上面，下缘渐隐到卡片底色；左下角为类型标记，右上角为提示。
 */
import { computed, ref, watch, type Component } from 'vue'
import { Box, Map as MapIcon, Palette, Users } from 'lucide-vue-next'
import type { ProjectType } from '../../../../../../shared/dto/projects'
import ProjectCover from '../../../../components/domain/ProjectCover.vue'
import { COVER_GRADIENTS } from '../../../../theme/tokens'
import { iconTone } from '../../icon-tone'

const props = withDefaults(
  defineProps<{
    iconUrl: string
    name: string
    type: ProjectType | null
    preset?: number
    /** 背景图；为空时用封面效果。 */
    backgroundUrl?: string
  }>(),
  { preset: 0, backgroundUrl: '' }
)
const tone = ref<string | null>(null)

watch(
  () => props.iconUrl,
  async (url) => (tone.value = await iconTone(url)),
  { immediate: true }
)

const style = computed(() => ({
  '--tone': tone.value ?? COVER_GRADIENTS[props.preset % COVER_GRADIENTS.length]?.[0]
}))
const TYPE_ICONS: Readonly<Record<ProjectType, Component>> = {
  addon: Box,
  map: MapIcon,
  lobby: Users,
  texture: Palette
}
const typeIcon = computed(() => (props.type ? TYPE_ICONS[props.type] : Box))
</script>

<template>
  <div class="art" :style="style">
    <span class="art__glow" aria-hidden="true" />
    <img v-if="backgroundUrl" class="art__bg" :src="backgroundUrl" alt="" decoding="async" />
    <span
      v-else-if="iconUrl"
      class="art__blur"
      :style="{ backgroundImage: `url(&quot;${iconUrl}&quot;)` }"
      aria-hidden="true"
    />
    <ProjectCover
      class="art__icon"
      :icon-url="iconUrl"
      :name="name"
      :type="type"
      :preset="preset"
      :size="60"
    />
    <span class="art__type"><component :is="typeIcon" :size="13" /></span>
    <span class="art__flag"><slot name="flag" /></span>
  </div>
</template>

<style scoped>
.art {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 8;
  overflow: hidden;
  background: var(--nw-bg-strong);
  isolation: isolate;
}

/* 主色光晕：中心偏上更亮，四周压暗 */
.art__glow {
  position: absolute;
  inset: 0;
  z-index: -2;
  background:
    radial-gradient(
      120% 90% at 50% 38%,
      color-mix(in srgb, var(--tone) 55%, transparent) 0%,
      color-mix(in srgb, var(--tone) 18%, transparent) 55%,
      transparent 100%
    ),
    var(--nw-bg-strong);
}

/* 图标放大后的模糊纹理，增加层次；下缘渐隐到卡片底色 */
.art__blur {
  position: absolute;
  inset: -20%;
  z-index: -1;
  background-position: center;
  background-size: cover;
  opacity: 0.32;
  filter: blur(22px) saturate(1.4);
}

/* 背景图铺满，稍压暗让封面与角标看得清 */
.art__bg {
  position: absolute;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(0.82);
}

.art::after {
  content: '';
  position: absolute;
  inset: auto 0 0;
  z-index: -1;
  height: 45%;
  background: linear-gradient(to bottom, transparent, var(--art-fade, var(--nw-bg-raised)));
}

.art__icon {
  border-radius: 14px;
  box-shadow:
    0 6px 18px color-mix(in srgb, var(--tone) 35%, rgba(0, 0, 0, 0.45)),
    0 1px 2px rgba(0, 0, 0, 0.4);
  transition: transform var(--nw-dur) var(--nw-ease);
}

.art__type {
  position: absolute;
  left: 8px;
  bottom: 8px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: var(--nw-radius-sm);
  background: color-mix(in srgb, var(--nw-bg-base) 70%, transparent);
  color: var(--nw-text-2);
  backdrop-filter: blur(6px);
}

.art__flag {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  gap: 4px;
}
</style>
