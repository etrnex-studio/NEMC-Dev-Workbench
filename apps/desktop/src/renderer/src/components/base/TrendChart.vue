<script setup lang="ts">
/**
 * 折线图 / 柱状图：多条序列、横向类目轴、自动刻度、悬停提示、图例开关。
 * 只负责展示，数据与文案由调用方传入；颜色取 token。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { niceTicks, tooltipStyle } from './chart-scale'

export interface ChartSeries {
  readonly name: string
  readonly values: readonly (number | null)[]
  /** token 名，例如 primary、info、warning、purple、cyan、error。 */
  readonly tone?: string
}

const props = withDefaults(
  defineProps<{
    labels: readonly string[]
    series: readonly ChartSeries[]
    kind?: 'line' | 'bar'
    height?: number
    /** 数值格式化，例如加单位或百分号。 */
    format?: (value: number) => string
  }>(),
  { kind: 'line', height: 240, format: (v: number) => v.toLocaleString() }
)

const TONES = ['primary', 'info', 'warning', 'purple', 'cyan', 'error']
// 按容器的实际宽度布局（1 个单位 = 1 像素），文字与线宽不随宽度放大
const box = ref<HTMLElement | null>(null)
const tip = ref<HTMLElement | null>(null)
const width = ref(600)
const tipWidth = ref(0)
let observer: ResizeObserver | undefined
let tipObserver: ResizeObserver | undefined

function measureTip(): void {
  if (tip.value) tipWidth.value = Math.ceil(tip.value.getBoundingClientRect().width)
}

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (entry) width.value = Math.max(240, Math.round(entry.contentRect.width))
  })
  if (box.value) observer.observe(box.value)
  tipObserver = new ResizeObserver(() => measureTip())
})
onBeforeUnmount(() => {
  observer?.disconnect()
  tipObserver?.disconnect()
})
const PAD = { left: 48, right: 12, top: 12, bottom: 24 }
const hidden = ref<ReadonlySet<string>>(new Set())
const hover = ref<number | null>(null)

watch(tip, (el, prev) => {
  if (prev) tipObserver?.unobserve(prev)
  if (el) {
    tipObserver?.observe(el)
    measureTip()
  }
})

const visible = computed(() => props.series.filter((s) => !hidden.value.has(s.name)))
const ticks = computed(() => {
  const values = visible.value.flatMap((s) => s.values.filter((v): v is number => v !== null))
  return niceTicks(Math.min(0, ...values), Math.max(1, ...values), 4)
})
const plotW = computed(() => width.value - PAD.left - PAD.right)
const plotH = computed(() => props.height - PAD.top - PAD.bottom)
const step = computed(() => plotW.value / Math.max(1, props.labels.length))
const x = (i: number) => PAD.left + step.value * (i + 0.5)
const y = (v: number) => {
  const t = ticks.value
  const lo = t[0] ?? 0
  const hi = t[t.length - 1] ?? 1
  return PAD.top + plotH.value * (1 - (v - lo) / (hi - lo || 1))
}
const toneOf = (s: ChartSeries, i: number) => `var(--nw-${s.tone ?? TONES[i % TONES.length]})`

function linePath(values: readonly (number | null)[]): string {
  let d = ''
  values.forEach((v, i) => {
    if (v === null) return
    d += `${d && values[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
  })
  return d
}

// 标签太多时只显示一部分，避免重叠
const labelEvery = computed(() => Math.max(1, Math.ceil(props.labels.length / 8)))

// 悬停提示的一行：序列名与当前位置的值
const tipText = (s: ChartSeries): string => {
  const v = hover.value === null ? undefined : s.values[hover.value]
  return `${s.name}：${v === null || v === undefined ? '-' : props.format(v)}`
}

const tipPosition = computed(() =>
  hover.value === null
    ? undefined
    : tooltipStyle({
        cursorX: x(hover.value),
        containerWidth: width.value,
        tipWidth: tipWidth.value
      })
)

watch([hover, visible, width], () => {
  if (hover.value !== null) void nextTick(measureTip)
})

function toggle(name: string): void {
  const next = new Set(hidden.value)
  if (next.has(name)) next.delete(name)
  else next.add(name)
  hidden.value = next
}

function onMove(e: MouseEvent): void {
  const rect = (e.currentTarget as SVGElement).getBoundingClientRect()
  const px = e.clientX - rect.left
  const i = Math.floor((px - PAD.left) / step.value)
  hover.value = i >= 0 && i < props.labels.length ? i : null
}
</script>

<template>
  <div class="chart">
    <div class="chart__legend">
      <button
        v-for="(s, i) in series"
        :key="s.name"
        type="button"
        class="chart__key"
        :class="{ 'is-off': hidden.has(s.name) }"
        @click="toggle(s.name)"
      >
        <i :style="{ background: toneOf(s, i) }" />{{ s.name }}
      </button>
    </div>
    <div ref="box" class="chart__box">
      <svg
        :viewBox="`0 0 ${width} ${height}`"
        :height="height"
        class="chart__svg"
        @mousemove="onMove"
        @mouseleave="hover = null"
      >
        <g class="chart__grid">
          <template v-for="t in ticks" :key="t">
            <line :x1="PAD.left" :x2="width - PAD.right" :y1="y(t)" :y2="y(t)" />
            <text :x="PAD.left - 6" :y="y(t) + 4" text-anchor="end">{{ format(t) }}</text>
          </template>
          <template v-for="(l, i) in labels" :key="l + i">
            <text v-if="i % labelEvery === 0" :x="x(i)" :y="height - 6" text-anchor="middle">
              {{ l }}
            </text>
          </template>
        </g>
        <line
          v-if="hover !== null"
          class="chart__cursor"
          :x1="x(hover)"
          :x2="x(hover)"
          :y1="PAD.top"
          :y2="PAD.top + plotH"
        />
        <template v-if="kind === 'line'">
          <path
            v-for="(s, i) in series"
            v-show="!hidden.has(s.name)"
            :key="s.name"
            class="chart__line"
            :d="linePath(s.values)"
            :style="{ stroke: toneOf(s, i) }"
            pathLength="1"
          />
        </template>
        <template v-else>
          <template v-for="(s, si) in visible" :key="s.name">
            <rect
              v-for="(v, i) in s.values"
              :key="i"
              class="chart__bar"
              :x="x(i) - step * 0.35 + (step * 0.7 * si) / visible.length"
              :y="v === null ? 0 : Math.min(y(v), y(0))"
              :width="(step * 0.7) / visible.length - 2"
              :height="v === null ? 0 : Math.abs(y(0) - y(v))"
              :style="{ fill: toneOf(s, series.indexOf(s)) }"
            />
          </template>
        </template>
      </svg>
      <Transition name="nw-fade">
        <div v-if="hover !== null" ref="tip" class="chart__tip" :style="tipPosition">
          <b>{{ labels[hover] }}</b>
          <span v-for="(s, i) in visible" :key="s.name">
            <i :style="{ background: toneOf(s, series.indexOf(s) >= 0 ? series.indexOf(s) : i) }" />
            <span class="chart__tip-text">{{ tipText(s) }}</span>
          </span>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.chart {
  min-width: 0;
  display: grid;
  gap: var(--nw-sp-2);
}

.chart__legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-3);
}

.chart__key {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--nw-text-2);
  font: inherit;
  font-size: var(--nw-fs-sm);
  cursor: pointer;
  transition: opacity var(--nw-dur) var(--nw-ease);
}

.chart__key i {
  width: 10px;
  height: 10px;
  border-radius: 2px;
}

.chart__key.is-off {
  opacity: 0.4;
}

.chart__box {
  position: relative;
  min-width: 0;
}

.chart__svg {
  display: block;
  width: 100%;
}

.chart__grid line {
  stroke: var(--nw-border);
}

.chart__grid text {
  fill: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.chart__cursor {
  stroke: var(--nw-border-strong);
  stroke-dasharray: 3 3;
}

.chart__line {
  fill: none;
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: chart-draw var(--nw-dur-slow) var(--nw-ease-out) forwards;
}

.chart__bar {
  transform-box: fill-box;
  transform-origin: bottom;
  animation: chart-grow var(--nw-dur-slow) var(--nw-ease-out) both;
}

@keyframes chart-draw {
  to {
    stroke-dashoffset: 0;
  }
}

@keyframes chart-grow {
  from {
    transform: scaleY(0);
  }
}

.chart__tip {
  position: absolute;
  top: 8px;
  z-index: 5;
  display: grid;
  gap: 2px;
  min-width: 120px;
  max-width: calc(100% - 16px);
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-overlay);
  box-shadow: var(--nw-shadow-md, 0 8px 24px rgba(0, 0, 0, 0.24));
  font-size: var(--nw-fs-sm);
  line-height: 1.4;
  pointer-events: none;
  white-space: nowrap;
}

.chart__tip b {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.chart__tip > span {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--nw-text-2);
}

.chart__tip-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.chart__tip i {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
</style>
