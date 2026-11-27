<script setup lang="ts">
/** 迷你折线：无坐标轴，从左到右画出。 */
import { computed } from 'vue'

const props = defineProps<{ values: readonly number[] }>()

const path = computed(() => {
  const v = props.values
  if (v.length < 2) return ''
  const max = Math.max(...v)
  const min = Math.min(...v)
  const span = max - min || 1
  return v
    .map(
      (n, i) =>
        `${i === 0 ? 'M' : 'L'}${((i / (v.length - 1)) * 100).toFixed(1)},${(22 - ((n - min) / span) * 20).toFixed(1)}`
    )
    .join(' ')
})
</script>

<template>
  <svg viewBox="0 0 100 24" preserveAspectRatio="none" class="mini" aria-hidden="true">
    <path :d="path" pathLength="1" />
  </svg>
</template>

<style scoped>
.mini {
  display: block;
  width: 120px;
  height: 28px;
}

.mini path {
  fill: none;
  stroke: var(--nw-text);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: mini-draw var(--nw-dur-slow) var(--nw-ease-out) forwards;
}

@keyframes mini-draw {
  to {
    stroke-dashoffset: 0;
  }
}
</style>
