<script setup lang="ts">
/** 轻量图片裁剪：固定输出比例，拖动移动、滚轮缩放、左右旋转，确定后输出目标尺寸的 PNG。 */
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { RotateCcw, RotateCw, Undo2 } from 'lucide-vue-next'
import {
  clampCrop,
  initialCrop,
  outputTransform,
  rotate,
  zoomAt,
  type CropState,
  type Size
} from './image-crop'
import AppDialog from '../base/AppDialog.vue'

const props = defineProps<{ file: File | null; output: Size }>()
const emit = defineEmits<{ cancel: []; change: []; confirm: [bytes: Uint8Array] }>()
const { t } = useI18n()
const STAGE = { width: 640, height: 380 }

const frame = computed<Size>(() => {
  const ratio = props.output.width / props.output.height
  const width = Math.min(STAGE.width - 48, (STAGE.height - 48) * ratio)
  return { width, height: width / ratio }
})
const image = shallowRef<HTMLImageElement | null>(null)
const natural = computed<Size>(() => ({
  width: image.value?.naturalWidth ?? 1,
  height: image.value?.naturalHeight ?? 1
}))
const geo = computed(() => ({ image: natural.value, frame: frame.value }))
const state = ref<CropState>({ rotation: 0, scale: 1, x: 0, y: 0 })
const busy = ref(false)
let url = ''

const imageStyle = computed(() => ({
  width: `${natural.value.width}px`,
  height: `${natural.value.height}px`,
  transform: `translate(-50%, -50%) translate(${state.value.x}px, ${state.value.y}px) rotate(${state.value.rotation}deg) scale(${state.value.scale})`
}))

function release(): void {
  if (url) URL.revokeObjectURL(url)
  url = ''
}

watch(
  () => props.file,
  (file) => {
    release()
    image.value = null
    if (!file) return
    url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      image.value = img
      state.value = initialCrop(natural.value, frame.value)
    }
    img.src = url
  },
  { immediate: true }
)
onBeforeUnmount(release)

let drag: { x: number; y: number; from: CropState } | null = null
function onDown(e: PointerEvent): void {
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  drag = { x: e.clientX, y: e.clientY, from: state.value }
}
function onMove(e: PointerEvent): void {
  if (!drag) return
  const next = {
    ...drag.from,
    x: drag.from.x + e.clientX - drag.x,
    y: drag.from.y + e.clientY - drag.y
  }
  state.value = clampCrop(next, natural.value, frame.value)
}
function onWheel(e: WheelEvent): void {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const x = e.clientX - box.left - box.width / 2
  const y = e.clientY - box.top - box.height / 2
  state.value = zoomAt(state.value, geo.value, { factor: Math.exp(-e.deltaY * 0.0015), x, y })
}
const turn = (step: 1 | -1) => (state.value = rotate(state.value, geo.value, step))
const reset = () => (state.value = initialCrop(natural.value, frame.value))

async function confirm(): Promise<void> {
  const img = image.value
  if (!img) return
  busy.value = true
  try {
    const canvas = document.createElement('canvas')
    canvas.width = props.output.width
    canvas.height = props.output.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const m = outputTransform(state.value, frame.value, props.output)
    ctx.imageSmoothingQuality = 'high'
    ctx.translate(m.translateX, m.translateY)
    ctx.rotate(m.radians)
    ctx.scale(m.scale, m.scale)
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (blob) emit('confirm', new Uint8Array(await blob.arrayBuffer()))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppDialog
    :show="file !== null"
    :title="t('imageField.cropTitle')"
    size="lg"
    :mask-closable="false"
    @close="emit('cancel')"
  >
    <div
      class="stage"
      :style="{ width: `${STAGE.width}px`, height: `${STAGE.height}px` }"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="drag = null"
      @pointercancel="drag = null"
      @wheel.prevent="onWheel"
    >
      <img
        v-if="image"
        class="stage__img"
        :src="image.src"
        :style="imageStyle"
        alt=""
        draggable="false"
      />
      <div
        class="stage__frame"
        :style="{ width: `${frame.width}px`, height: `${frame.height}px` }"
      />
    </div>
    <div class="tools">
      <NButton size="small" quaternary @click="turn(-1)"
        ><RotateCcw :size="14" />{{ t('imageField.rotateLeft') }}</NButton
      >
      <NButton size="small" quaternary @click="turn(1)"
        ><RotateCw :size="14" />{{ t('imageField.rotateRight') }}</NButton
      >
      <NButton size="small" quaternary @click="reset"
        ><Undo2 :size="14" />{{ t('imageField.reset') }}</NButton
      >
      <span class="tools__hint">{{
        t('imageField.cropHint', { width: output.width, height: output.height })
      }}</span>
    </div>
    <template #action>
      <div class="actions">
        <NButton @click="emit('change')">{{ t('imageField.change') }}</NButton>
        <span class="actions__gap" />
        <NButton @click="emit('cancel')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="busy" :disabled="!image" @click="confirm">{{
          t('imageField.confirm')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.stage {
  position: relative;
  overflow: hidden;
  border-radius: var(--nw-radius-md);
  background: repeating-conic-gradient(var(--nw-bg-strong) 0 25%, var(--nw-bg-panel) 0 50%) 0 0 /
    16px 16px;
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.stage:active {
  cursor: grabbing;
}

.stage__img {
  position: absolute;
  top: 50%;
  left: 50%;
  max-width: none;
  transform-origin: center;
  pointer-events: none;
}

/* 裁剪框外压暗 */
.stage__frame {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  outline: 1px solid var(--nw-text);
  box-shadow: 0 0 0 9999px var(--nw-scrim);
  pointer-events: none;
}

.tools {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
  margin-top: var(--nw-sp-3);
}

.tools .n-button :deep(svg) {
  margin-right: 4px;
}

.tools__hint {
  margin-left: auto;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.actions {
  display: flex;
  gap: var(--nw-sp-2);
}

.actions__gap {
  flex: 1;
}
</style>
