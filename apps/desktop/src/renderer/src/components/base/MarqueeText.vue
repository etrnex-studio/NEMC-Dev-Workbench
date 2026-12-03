<script setup lang="ts">
/**
 * 单行文字：放得下时静止；放不下时停顿片刻后缓慢向左滚动，首尾相接循环，悬停时暂停。
 * 系统要求减少动态效果时不滚动，改为省略号。内容可以用默认插槽（例如哈希加说明）。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{ text?: string; title?: string }>(), {
  text: '',
  title: undefined
})

/** 每秒移动的像素、两份内容之间的间距与每圈开头的停顿。 */
const SPEED = 26
const GAP = 40
const HOLD_MS = 1800
const reducedQuery =
  typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null

const box = ref<HTMLElement | null>(null)
const copy = ref<HTMLElement | null>(null)
const track = ref<HTMLElement | null>(null)
const distance = ref(0)
let observer: ResizeObserver | null = null
let animation: Animation | null = null

const moving = computed(() => distance.value > 0 && !(reducedQuery?.matches ?? false))

function measure(): void {
  const width = copy.value?.scrollWidth ?? 0
  const room = box.value?.clientWidth ?? 0
  distance.value = room > 0 && width - room > 1 ? width + GAP : 0
}

function restart(): void {
  animation?.cancel()
  animation = null
  if (!moving.value || !track.value) return
  const travel = (distance.value / SPEED) * 1000
  const total = travel + HOLD_MS
  animation = track.value.animate(
    [
      { transform: 'translateX(0)', offset: 0 },
      { transform: 'translateX(0)', offset: HOLD_MS / total },
      { transform: `translateX(-${distance.value}px)`, offset: 1 }
    ],
    { duration: total, iterations: Infinity, easing: 'linear' }
  )
}

watch(distance, () => void nextTick(restart))
watch(
  () => props.text,
  () => void nextTick(measure)
)

onMounted(() => {
  observer = new ResizeObserver(measure)
  if (box.value) observer.observe(box.value)
  if (copy.value) observer.observe(copy.value)
  reducedQuery?.addEventListener('change', restart)
  measure()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  reducedQuery?.removeEventListener('change', restart)
  animation?.cancel()
})
</script>

<template>
  <span
    ref="box"
    class="marquee"
    :class="{ 'is-moving': moving }"
    :title="title ?? text"
    @mouseenter="animation?.pause()"
    @mouseleave="animation?.play()"
  >
    <span ref="track" class="marquee__track">
      <span ref="copy" class="marquee__copy"
        ><slot>{{ text }}</slot></span
      >
      <span v-if="moving" class="marquee__copy" aria-hidden="true"
        ><slot>{{ text }}</slot></span
      >
    </span>
  </span>
</template>

<style scoped>
.marquee {
  display: block;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}

/* 静止时内容可以收窄并显示省略号；滚动时两份内容并排，左右边缘渐隐 */
.marquee__track {
  display: inline-flex;
  max-width: 100%;
  vertical-align: top;
}

.marquee__copy {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.marquee.is-moving {
  mask-image: linear-gradient(
    90deg,
    transparent,
    var(--nw-text) 10px,
    var(--nw-text) calc(100% - 16px),
    transparent
  );
}

.marquee.is-moving .marquee__track {
  gap: 40px;
  max-width: none;
  will-change: transform;
}

.marquee.is-moving .marquee__copy {
  flex: none;
  overflow: visible;
}
</style>
