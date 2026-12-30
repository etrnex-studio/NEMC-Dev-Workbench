<script setup lang="ts">
/** 统计卡片：图标、标签与提示、数值、变化（上升为绿、下降为红）、可选迷你折线。 */
import { computed, type Component } from 'vue'

const props = defineProps<{
  label: string
  value: string
  hint?: string
  delta?: string
  /** 变化为负面时（下降、退款率上升等）显示为红色。 */
  down?: boolean
  trend?: readonly number[]
  /** 迷你折线与图标的颜色变量名，例如 primary、info、warning、purple。 */
  tone?: string
  /** 标签前的图标。 */
  icon?: Component
}>()

const path = computed(() => {
  const t = props.trend ?? []
  if (t.length < 2) return ''
  const max = Math.max(...t)
  const min = Math.min(...t)
  const span = max - min || 1
  return t
    .map(
      (v, i) =>
        `${i === 0 ? 'M' : 'L'}${((i / (t.length - 1)) * 100).toFixed(2)},${(28 - ((v - min) / span) * 24).toFixed(2)}`
    )
    .join(' ')
})
</script>

<template>
  <div class="stat nw-grad-frame nw-beam-top nw-pressable">
    <div class="stat__label">
      <span class="stat__name" :title="label">
        <component :is="icon" v-if="icon" :size="14" class="stat__icon" />
        <span class="stat__label-text">{{ label }}</span>
      </span>
      <span v-if="hint" class="stat__hint">{{ hint }}</span>
    </div>
    <div class="stat__body">
      <div class="stat__numbers">
        <div class="stat__value">{{ value }}</div>
        <div v-if="delta" class="stat__delta" :class="{ 'is-down': down }">{{ delta }}</div>
      </div>
      <svg
        v-if="path"
        viewBox="0 0 100 32"
        preserveAspectRatio="none"
        class="stat__spark"
        aria-hidden="true"
      >
        <path :d="path" :style="{ stroke: `var(--nw-${tone ?? 'primary'})` }" pathLength="1" />
      </svg>
    </div>
  </div>
</template>

<style scoped>
.stat {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px var(--nw-sp-4) 12px;
  border-radius: var(--nw-radius-lg);
  overflow: hidden;
}

.stat__label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-2);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.stat__name {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
}

.stat__label-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stat__icon {
  flex: none;
  color: var(--nw-text-3);
}

.stat__hint {
  flex: none;
  color: var(--nw-text-3);
  white-space: nowrap;
}

.stat__body {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.stat__numbers {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.stat__value {
  font: 600 22px / 1.2 var(--nw-mono);
  letter-spacing: -0.025em;
  font-variant-numeric: tabular-nums;
  color: var(--nw-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stat__delta {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  font-variant-numeric: tabular-nums;
  color: var(--nw-success);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stat__delta.is-down {
  color: var(--nw-error);
}

.stat__spark {
  flex: none;
  width: 68px;
  height: 26px;
}

/* 折线从左到右画出 */
.stat__spark path {
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: stat-draw var(--nw-dur-slow) var(--nw-ease-out) 120ms forwards;
}

@keyframes stat-draw {
  to {
    stroke-dashoffset: 0;
  }
}
</style>
