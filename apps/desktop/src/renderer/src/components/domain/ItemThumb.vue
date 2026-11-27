<script setup lang="ts">
/** 组件缩略图：有图标时显示图标，没有或加载失败时显示名称首字与按名称取色的底色。 */
import { computed, ref, watch } from 'vue'

const props = withDefaults(defineProps<{ url?: string; name: string; size?: number }>(), {
  url: '',
  size: 36
})

const TONES = ['primary', 'info', 'warning', 'purple', 'cyan', 'error'] as const
const broken = ref(false)
watch(
  () => props.url,
  () => void (broken.value = false)
)

const letter = computed(() => [...props.name.trim()][0] ?? '?')
const tone = computed(() => {
  const hash = [...props.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  return TONES[hash % TONES.length] ?? 'primary'
})
const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  '--thumb-tone': `var(--nw-${tone.value})`,
  '--thumb-soft': `var(--nw-${tone.value}-soft)`,
  fontSize: `${Math.round(props.size * 0.42)}px`
}))
</script>

<template>
  <span class="thumb" :style="style">
    <Transition name="nw-fade" mode="out-in">
      <img
        v-if="url && !broken"
        :key="url"
        :src="url"
        alt=""
        loading="lazy"
        decoding="async"
        @error="broken = true"
      />
      <span v-else key="letter" class="thumb__letter">{{ letter }}</span>
    </Transition>
  </span>
</template>

<style scoped>
.thumb {
  display: inline-grid;
  place-items: center;
  flex: none;
  overflow: hidden;
  border-radius: var(--nw-radius-md);
  background: var(--thumb-soft);
  box-shadow: inset 0 0 0 1px var(--nw-border);
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumb__letter {
  font-weight: 600;
  line-height: 1;
  color: var(--thumb-tone);
}
</style>
