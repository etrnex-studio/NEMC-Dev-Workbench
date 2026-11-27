<script setup lang="ts">
/**
 * 加载占位：延迟出现（快速返回时不闪一下），只有很淡的描边与两条细线，不做闪烁动画。
 * 只输出若干占位块，排列方式（网格或纵向）由外层决定。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(defineProps<{ count?: number; height?: number; delay?: number }>(), {
  count: 3,
  height: 120,
  delay: 300
})
const shown = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

onMounted(() => {
  timer = setTimeout(() => (shown.value = true), props.delay)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <template v-if="shown">
    <div
      v-for="i in count"
      :key="i"
      class="skeleton"
      :style="{ height: `${height}px`, '--i': i - 1 }"
      aria-hidden="true"
    >
      <span class="skeleton__line" />
      <span class="skeleton__line skeleton__line--short" />
    </div>
  </template>
</template>

<style scoped>
.skeleton {
  display: grid;
  align-content: start;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-4);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: transparent;
  animation: skeleton-in var(--nw-dur-slow) var(--nw-ease-out) both;
  animation-delay: calc(var(--i) * 40ms);
}

.skeleton__line {
  width: 55%;
  height: 10px;
  border-radius: 5px;
  background: var(--nw-bg-raised);
}

.skeleton__line--short {
  width: 32%;
}

@keyframes skeleton-in {
  from {
    opacity: 0;
  }
}
</style>
