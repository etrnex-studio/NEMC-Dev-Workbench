<script setup lang="ts">
/** 火焰图：自上而下，宽度为总耗时占比，同名函数同色；悬停显示详情，点击放大，点上方路径返回。 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NBreadcrumb, NBreadcrumbItem } from 'naive-ui'
import type { PerfNode } from '../../../../../../shared/dto/logs'
import { hueOf, layoutFlame, rectAt, type FlameRect } from '../../perf/flame-layout'
import { formatCount, formatNs, formatPercent, locationOf, percentOf } from '../../perf/perf-format'

const props = defineProps<{ roots: readonly PerfNode[] }>()
const { t } = useI18n()
const ROW = 20
const TIP_WIDTH = 280

const box = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const width = ref(0)
const zoom = ref<PerfNode[]>([])
const hover = ref<{ rect: FlameRect; x: number; y: number } | null>(null)

const shown = computed(() => {
  const focus = zoom.value.at(-1)
  return focus ? [focus] : props.roots
})
const rects = computed(() => layoutFlame(shown.value, width.value, 0.5))
const depth = computed(() => rects.value.reduce((n, r) => Math.max(n, r.depth + 1), 1))
const whole = computed(() => props.roots.reduce((n, r) => n + r.total, 0))
const tipLeft = computed(() => {
  const x = hover.value?.x ?? 0
  return x + 14 + TIP_WIDTH > width.value ? Math.max(0, x - TIP_WIDTH - 14) : x + 14
})

/** 放得下的名称：放不下时截断并加省略号，太窄时不写。 */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= max) lo = mid
    else hi = mid - 1
  }
  return lo > 0 ? `${text.slice(0, lo)}…` : ''
}

function paint(ctx: CanvasRenderingContext2D, r: FlameRect): void {
  const y = r.depth * ROW
  const active = hover.value?.rect.node === r.node
  ctx.fillStyle = `hsl(${hueOf(r.node.name)}, 78%, ${active ? 68 : 58}%)`
  ctx.fillRect(r.x, y, Math.max(r.w - 1, 0.5), ROW - 1)
  if (r.w < 28) return
  ctx.fillStyle = '#1d1a16'
  ctx.fillText(fit(ctx, r.node.name, r.w - 8), r.x + 4, y + ROW / 2)
}

function draw(): void {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return
  const ratio = window.devicePixelRatio || 1
  const height = depth.value * ROW
  el.width = Math.round(width.value * ratio)
  el.height = Math.round(height * ratio)
  el.style.height = `${height}px`
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width.value, height)
  ctx.font = `12px ${getComputedStyle(el).fontFamily}`
  ctx.textBaseline = 'middle'
  for (const r of rects.value) paint(ctx, r)
}

function onMove(e: MouseEvent): void {
  const bounds = canvas.value?.getBoundingClientRect()
  if (!bounds) return
  const x = e.clientX - bounds.left
  const y = e.clientY - bounds.top
  const rect = rectAt(rects.value, { x, y }, ROW)
  hover.value = rect ? { rect, x, y } : null
}

/** 点击放大到这个节点；点当前放大的节点则退回上一层。 */
function onClick(): void {
  const node = hover.value?.rect.node
  if (!node) return
  zoom.value = node === zoom.value.at(-1) ? zoom.value.slice(0, -1) : [...zoom.value, node]
  hover.value = null
}

const observer = new ResizeObserver(() => (width.value = box.value?.clientWidth ?? 0))
onMounted(() => box.value && observer.observe(box.value))
onBeforeUnmount(() => observer.disconnect())
watch(
  () => props.roots,
  () => (zoom.value = [])
)
watch([rects, hover], draw, { flush: 'post' })
</script>

<template>
  <div class="flame">
    <div class="flame__bar">
      <NBreadcrumb>
        <NBreadcrumbItem @click="zoom = []">{{ t('logs.perf.flame.all') }}</NBreadcrumbItem>
        <NBreadcrumbItem v-for="(node, i) in zoom" :key="i" @click="zoom = zoom.slice(0, i + 1)">
          {{ node.name }}
        </NBreadcrumbItem>
      </NBreadcrumb>
      <span class="flame__hint">{{ t('logs.perf.flame.hint') }}</span>
    </div>
    <div ref="box" class="flame__body">
      <canvas
        ref="canvas"
        class="flame__canvas"
        @mousemove="onMove"
        @mouseleave="hover = null"
        @click="onClick"
      />
      <div
        v-if="hover"
        class="flame__tip"
        :style="{ left: `${tipLeft}px`, top: `${hover.y + 14}px`, width: `${TIP_WIDTH}px` }"
      >
        <strong class="flame__name">{{ hover.rect.node.name }}</strong>
        <span v-if="hover.rect.node.file" class="flame__muted">
          {{ locationOf(hover.rect.node.file, hover.rect.node.line) }}
        </span>
        <span>
          {{ t('logs.perf.cols.total') }}
          {{ formatNs(hover.rect.node.total) }}
          ({{ formatPercent(percentOf(hover.rect.node.total, whole)) }})
        </span>
        <span>{{ t('logs.perf.cols.self') }} {{ formatNs(hover.rect.node.self) }}</span>
        <span>{{ t('logs.perf.cols.calls') }} {{ formatCount(hover.rect.node.calls) }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.flame {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: var(--nw-sp-2);
  height: 100%;
}

.flame__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  min-width: 0;
}

.flame__hint,
.flame__muted {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.flame__body {
  position: relative;
  overflow: auto;
}

.flame__canvas {
  display: block;
  width: 100%;
  font-family: var(--nw-mono);
  cursor: pointer;
}

.flame__tip {
  position: absolute;
  display: grid;
  gap: 2px;
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-overlay);
  box-shadow: 0 4px 16px var(--nw-shadow);
  font-size: var(--nw-fs-xs);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.flame__name {
  overflow-wrap: anywhere;
  font-family: var(--nw-mono);
}
</style>
