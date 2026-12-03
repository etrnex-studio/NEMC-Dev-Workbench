/** 通用预览画布缩放与拖拽平移控制器：支持 Ctrl+滚轮以光标为中心缩放、鼠标左/中键拖拽平移与适应窗口。 */
import { computed, ref, type Ref } from 'vue'

export interface ZoomPanOptions {
  readonly minZoom?: number
  readonly maxZoom?: number
  readonly initialZoom?: number
}

interface ZoomPanState {
  readonly zoomPct: Ref<number>
  readonly panX: Ref<number>
  readonly panY: Ref<number>
  readonly dragging: Ref<boolean>
  readonly minZoom: number
  readonly maxZoom: number
}

export function clampZoomPct(value: number, min = 25, max = 500): number {
  if (!Number.isFinite(value)) return 100
  return Math.max(min, Math.min(max, Math.round(value)))
}

export function computeFitZoomPct(
  content: { readonly width: number; readonly height: number },
  viewport: { readonly width: number; readonly height: number },
  opts: { readonly min?: number; readonly max?: number; readonly cap?: number } = {}
): number {
  if (content.width <= 0 || content.height <= 0 || viewport.width <= 0 || viewport.height <= 0) {
    return 100
  }
  const cap = opts.cap ?? 1.5
  const ratio = Math.min(viewport.width / content.width, viewport.height / content.height, cap)
  return clampZoomPct(ratio * 100, opts.min ?? 25, opts.max ?? 500)
}

function createWheelHandler(state: ZoomPanState) {
  return (e: WheelEvent): void => {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    const oldScale = state.zoomPct.value / 100
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
    const nextPct = clampZoomPct(state.zoomPct.value * factor, state.minZoom, state.maxZoom)
    if (nextPct === state.zoomPct.value) return
    const target = e.currentTarget as HTMLElement | null
    if (target) {
      const rect = target.getBoundingClientRect()
      const cx = e.clientX - rect.left - rect.width / 2
      const cy = e.clientY - rect.top - rect.height / 2
      const ratio = nextPct / 100 / oldScale
      state.panX.value = Math.round(cx - (cx - state.panX.value) * ratio)
      state.panY.value = Math.round(cy - (cy - state.panY.value) * ratio)
    }
    state.zoomPct.value = nextPct
  }
}

function createPointerHandlers(state: ZoomPanState) {
  let startX = 0
  let startY = 0
  let originPanX = 0
  let originPanY = 0
  let activePointerId: number | null = null

  function onPointerDown(e: PointerEvent): void {
    if (e.button !== 0 && e.button !== 1) return
    const target = e.target as HTMLElement | null
    if (target?.closest('[data-pan-ignore]')) return
    e.preventDefault()
    activePointerId = e.pointerId
    state.dragging.value = true
    startX = e.clientX
    startY = e.clientY
    originPanX = state.panX.value
    originPanY = state.panY.value
    ;(e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId)
  }

  function onPointerMove(e: PointerEvent): void {
    if (!state.dragging.value || activePointerId !== e.pointerId) return
    state.panX.value = Math.round(originPanX + (e.clientX - startX))
    state.panY.value = Math.round(originPanY + (e.clientY - startY))
  }

  function stopDrag(e: PointerEvent): void {
    if (!state.dragging.value || activePointerId !== e.pointerId) return
    state.dragging.value = false
    activePointerId = null
    ;(e.currentTarget as HTMLElement | null)?.releasePointerCapture?.(e.pointerId)
  }

  return { onPointerDown, onPointerMove, onPointerUp: stopDrag, onPointerCancel: stopDrag }
}

export function useZoomPan(opts: ZoomPanOptions = {}) {
  const minZoom = opts.minZoom ?? 25
  const maxZoom = opts.maxZoom ?? 500
  const state: ZoomPanState = {
    zoomPct: ref(clampZoomPct(opts.initialZoom ?? 100, minZoom, maxZoom)),
    panX: ref(0),
    panY: ref(0),
    dragging: ref(false),
    minZoom,
    maxZoom
  }
  const setZoom = (next: number) => {
    state.zoomPct.value = clampZoomPct(next, minZoom, maxZoom)
  }
  const resetPan = () => {
    state.panX.value = 0
    state.panY.value = 0
  }
  const resetView = (pct = 100) => {
    setZoom(pct)
    resetPan()
  }
  const fitToBox = (
    content: { readonly width: number; readonly height: number },
    viewport: { readonly width: number; readonly height: number },
    cap = 1.5
  ) => {
    state.zoomPct.value = computeFitZoomPct(content, viewport, { min: minZoom, max: maxZoom, cap })
    resetPan()
  }
  const transformStyle = computed(() => ({
    transform: `translate(${state.panX.value}px, ${state.panY.value}px) scale(${state.zoomPct.value / 100})`
  }))
  return {
    zoomPct: state.zoomPct,
    panX: state.panX,
    panY: state.panY,
    dragging: state.dragging,
    transformStyle,
    setZoom,
    resetPan,
    resetView,
    fitToBox,
    onWheel: createWheelHandler(state),
    ...createPointerHandlers(state)
  }
}
