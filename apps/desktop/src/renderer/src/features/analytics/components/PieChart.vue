<script setup lang="ts">
/** 环形图：每个资源一块，右侧图例列出数值与占比；悬停一块时中心显示其数值。 */
import { computed, ref } from 'vue'
import type { PieSlice } from '../composables/track-series'

const props = defineProps<{ slices: readonly PieSlice[]; format: (v: number) => string }>()

const R = 70
const C = 2 * Math.PI * R
const hover = ref<number | null>(null)

const total = computed(() => props.slices.reduce((sum, s) => sum + Math.max(0, s.value), 0))
const arcs = computed(() => {
  let offset = 0
  return props.slices.map((s) => {
    const share = total.value > 0 ? Math.max(0, s.value) / total.value : 0
    const arc = { ...s, share, dash: `${share * C} ${C}`, offset: -offset * C }
    offset += share
    return arc
  })
})
const percent = (share: number): string => `${(share * 100).toFixed(2)}%`
const legendText = (value: number, share: number): string =>
  `${props.format(value)} (${percent(share)})`
const center = computed(() => (hover.value === null ? null : arcs.value[hover.value]))
</script>

<template>
  <div class="pie">
    <svg viewBox="0 0 200 200" class="pie__svg" aria-hidden="true">
      <circle cx="100" cy="100" :r="R" class="pie__track" />
      <g class="pie__ring">
        <circle
          v-for="(a, i) in arcs"
          :key="a.name"
          cx="100"
          cy="100"
          :r="R"
          class="pie__arc"
          :class="{ 'is-dim': hover !== null && hover !== i }"
          :stroke-dasharray="a.dash"
          :stroke-dashoffset="a.offset"
          :style="{ stroke: `var(--nw-${a.tone})`, '--i': i }"
          @mouseenter="hover = i"
          @mouseleave="hover = null"
        />
      </g>
      <text v-if="center" x="100" y="96" text-anchor="middle" class="pie__value">
        {{ format(center.value) }}
      </text>
      <text v-if="center" x="100" y="116" text-anchor="middle" class="pie__share">
        {{ percent(center.share) }}
      </text>
    </svg>
    <ul class="pie__legend">
      <li
        v-for="(a, i) in arcs"
        :key="a.name"
        class="nw-rise"
        :class="{ 'is-active': hover === i }"
        :style="{ '--i': i }"
        @mouseenter="hover = i"
        @mouseleave="hover = null"
      >
        <i :style="{ background: `var(--nw-${a.tone})` }" />
        <span class="pie__name">{{ a.name }}</span>
        <span class="pie__num">{{ legendText(a.value, a.share) }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.pie {
  display: grid;
  grid-template-columns: minmax(180px, 240px) minmax(0, 1fr);
  align-items: center;
  gap: var(--nw-sp-5);
}

.pie__svg {
  width: 100%;
  height: auto;
}

.pie__track {
  fill: none;
  stroke: var(--nw-bg-strong);
  stroke-width: 28;
}

.pie__ring {
  transform: rotate(-90deg);
  transform-origin: 100px 100px;
  animation: pie-in var(--nw-dur-slow) var(--nw-ease-out) both;
}

.pie__arc {
  fill: none;
  stroke-width: 28;
  cursor: pointer;
  transition: opacity var(--nw-dur) var(--nw-ease);
}

.pie__arc.is-dim {
  opacity: 0.3;
}

.pie__value {
  fill: var(--nw-text);
  font: 600 18px var(--nw-mono);
}

.pie__share {
  fill: var(--nw-text-3);
  font-size: 12px;
}

@keyframes pie-in {
  from {
    opacity: 0;
    transform: rotate(-90deg) scale(0.92);
  }
  to {
    transform: rotate(-90deg);
  }
}

.pie__legend {
  display: grid;
  gap: var(--nw-sp-1);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--nw-fs-sm);
}

.pie__legend li {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  padding: 2px var(--nw-sp-2);
  border-radius: var(--nw-radius-sm);
  transition: background-color var(--nw-dur) var(--nw-ease);
}

.pie__legend li.is-active {
  background: var(--nw-bg-strong);
}

.pie__legend i {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 2px;
}

.pie__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pie__num {
  color: var(--nw-text-2);
  font-family: var(--nw-mono);
}
</style>
