<script setup lang="ts">
/** 项目封面：有封面图片时显示图片，否则在预设渐变上显示名称首字。 */
import { computed, ref, watch } from 'vue'
import type { ProjectType } from '../../../../shared/dto/projects'
import { COVER_GRADIENTS } from '../../theme/tokens'

const props = withDefaults(
  defineProps<{
    iconUrl: string
    name: string
    type: ProjectType | null
    /** 预设渐变的序号，见 COVER_GRADIENTS。 */
    preset?: number
    size?: number
  }>(),
  { preset: 0, size: 48 }
)
const broken = ref(false)
watch(
  () => props.iconUrl,
  () => (broken.value = false)
)
const initial = computed(() => Array.from(props.name.trim())[0]?.toUpperCase() ?? '?')
const style = computed(() => {
  const [from, to] = COVER_GRADIENTS[props.preset % COVER_GRADIENTS.length] ?? ['', '']
  return {
    width: `${props.size}px`,
    height: `${props.size}px`,
    fontSize: `${Math.round(props.size * 0.42)}px`,
    '--cover-from': from,
    '--cover-to': to
  }
})
</script>

<template>
  <span class="cover" :class="{ 'is-image': iconUrl && !broken }" :style="style">
    <img
      v-if="iconUrl && !broken"
      :src="iconUrl"
      alt=""
      class="cover__img"
      decoding="async"
      @error="broken = true"
    />
    <span v-else class="cover__initial" aria-hidden="true">{{ initial }}</span>
  </span>
</template>

<style scoped>
.cover {
  position: relative;
  display: inline-grid;
  place-items: center;
  flex: none;
  overflow: hidden;
  border-radius: 22%;
  background: linear-gradient(135deg, var(--cover-from), var(--cover-to));
  color: var(--nw-on-color);
  font-weight: 700;
  text-shadow: 0 1px 2px var(--nw-shadow);
}

.cover.is-image {
  background: var(--nw-bg-strong);
}

/* 像素风的包图标放大时保持清晰 */
.cover__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  image-rendering: pixelated;
}
</style>
