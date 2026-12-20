<script setup lang="ts">
/** 停靠区域拖拽分割条：支持水平与垂直方向实时拖拽调整相邻停靠栏尺寸。 */
import { onBeforeUnmount, ref } from 'vue'

const props = defineProps<{
  readonly direction: 'vertical' | 'horizontal'
}>()

const emit = defineEmits<{
  delta: [px: number]
}>()

const active = ref(false)
let stopDrag: (() => void) | null = null

function onMouseDown(e: MouseEvent): void {
  e.preventDefault()
  stopDrag?.()
  active.value = true
  let last = props.direction === 'vertical' ? e.clientX : e.clientY
  const onMove = (ev: MouseEvent): void => {
    const cur = props.direction === 'vertical' ? ev.clientX : ev.clientY
    const diff = cur - last
    if (diff !== 0) {
      last = cur
      emit('delta', diff)
    }
  }
  const cleanup = (): void => {
    active.value = false
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', cleanup)
    if (stopDrag === cleanup) stopDrag = null
  }
  stopDrag = cleanup
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', cleanup)
}

onBeforeUnmount(() => {
  stopDrag?.()
})
</script>

<template>
  <div
    class="splitter"
    :class="[`splitter--${direction}`, { 'splitter--active': active }]"
    @mousedown="onMouseDown"
  />
</template>

<style scoped>
.splitter {
  flex-shrink: 0;
  background: var(--nw-border);
  user-select: none;
  transition: background-color 120ms ease;
}

.splitter--vertical {
  width: 4px;
  cursor: col-resize;
}

.splitter--horizontal {
  height: 4px;
  cursor: row-resize;
}

.splitter:hover,
.splitter--active {
  background: var(--nw-primary);
}
</style>
