<script setup lang="ts">
/**
 * 图片素材框：外框与要求的尺寸同比例，选图后先裁剪成精确尺寸再上传。
 * 上传由调用方提供，组件只负责选择、裁剪与预览。
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSpin, useMessage } from 'naive-ui'
import { ImagePlus, RefreshCw, X } from 'lucide-vue-next'
import ImageCropper from './ImageCropper.vue'

const props = defineProps<{
  url: string
  name: string
  width: number
  height: number
  maxBytes: number
  /** 上传裁剪结果，成功时返回图片地址与文件名。 */
  upload: (
    bytes: Uint8Array,
    fileName: string
  ) => Promise<{ url: string; fileName: string } | undefined>
  /** 预览框的最大高度，避免竖图占满表单。 */
  maxHeight?: number
}>()
const emit = defineEmits<{ 'update:url': [url: string]; 'update:name': [name: string] }>()
const { t } = useI18n()
const message = useMessage()
const input = ref<HTMLInputElement | null>(null)
const file = ref<File | null>(null)
const uploading = ref(false)
const dragging = ref(false)
const ACCEPT = ['image/png', 'image/jpeg']

// 整个素材框（预览与说明）按要求尺寸的比例定宽；用 max-width 才能限制自动排列时的内容宽度，
// 文件名与说明在这个宽度内换行，换图后不会把外层的排列撑宽
const fieldStyle = computed(() => ({
  width: '100%',
  maxWidth: `${((props.maxHeight ?? 240) * props.width) / props.height}px`
}))
const boxStyle = computed(() => ({ aspectRatio: `${props.width} / ${props.height}` }))
const maxMb = computed(() => Math.round(props.maxBytes / 1024 / 1024))

function accept(candidate: File | undefined): void {
  if (!candidate) return
  if (!ACCEPT.includes(candidate.type)) return void message.error(t('imageField.badType'))
  if (candidate.size > props.maxBytes)
    return void message.error(t('imageField.tooLarge', { size: maxMb.value }))
  file.value = candidate
}

function pick(): void {
  if (input.value) input.value.value = ''
  input.value?.click()
}

function onDrop(e: DragEvent): void {
  dragging.value = false
  accept(e.dataTransfer?.files[0])
}

async function onCropped(bytes: Uint8Array): Promise<void> {
  const base = (file.value?.name ?? 'image').replace(/\.[^.]+$/, '')
  file.value = null
  uploading.value = true
  try {
    const result = await props.upload(bytes, `${base}.png`)
    if (!result) return
    emit('update:url', result.url)
    emit('update:name', result.fileName)
  } finally {
    uploading.value = false
  }
}

function clear(): void {
  emit('update:url', '')
  emit('update:name', '')
}
</script>

<template>
  <div class="field" :style="fieldStyle">
    <div
      class="field__box"
      :class="{ 'has-image': url, 'is-dragging': dragging }"
      :style="boxStyle"
      role="button"
      tabindex="0"
      @click="!url && pick()"
      @keydown.enter="pick"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      <NSpin v-if="uploading" size="small" class="field__spin" />
      <template v-else-if="url">
        <img :src="url" alt="" class="field__img" />
        <div class="field__mask">
          <button type="button" class="field__op" @click.stop="pick">
            <RefreshCw :size="14" />{{ t('imageField.replace') }}
          </button>
          <button type="button" class="field__op" @click.stop="clear">
            <X :size="14" />{{ t('imageField.remove') }}
          </button>
        </div>
      </template>
      <div v-else class="field__empty">
        <ImagePlus :size="22" />
        <span>{{ t('imageField.pick') }}</span>
        <small>{{ `${width} × ${height}` }}</small>
      </div>
    </div>
    <div class="field__meta">
      <span v-if="url && name" class="field__name">{{ name }}</span>
      <span>{{ t('imageField.rule', { width, height, size: maxMb }) }}</span>
    </div>
    <input
      ref="input"
      type="file"
      accept=".png,.jpg,.jpeg,image/png,image/jpeg"
      hidden
      @change="accept(input?.files?.[0])"
    />
    <ImageCropper
      :file="file"
      :output="{ width, height }"
      @cancel="file = null"
      @change="pick"
      @confirm="onCropped"
    />
  </div>
</template>

<style scoped>
.field {
  display: grid;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.field__box {
  position: relative;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 1px dashed var(--nw-border-strong);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
  color: var(--nw-text-3);
  cursor: pointer;
  transition:
    border-color var(--nw-dur) var(--nw-ease),
    background-color var(--nw-dur) var(--nw-ease),
    color var(--nw-dur) var(--nw-ease);
}

.field__box:hover,
.field__box:focus-visible,
.field__box.is-dragging {
  border-color: var(--nw-primary);
  background: var(--nw-bg-raised);
  color: var(--nw-text-2);
  outline: none;
}

.field__box.has-image {
  border-style: solid;
  cursor: default;
}

.field__empty {
  display: grid;
  justify-items: center;
  gap: 4px;
  font-size: var(--nw-fs-sm);
}

.field__empty small {
  font-variant-numeric: tabular-nums;
  color: var(--nw-text-3);
}

.field__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  animation: nw-rise var(--nw-dur-slow) var(--nw-ease-out) both;
}

.field__mask {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--nw-sp-2);
  background: var(--nw-scrim);
  opacity: 0;
  transition: opacity var(--nw-dur) var(--nw-ease);
}

.field__box:hover .field__mask,
.field__box:focus-within .field__mask {
  opacity: 1;
}

.field__op {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-overlay);
  color: var(--nw-text);
  font: inherit;
  font-size: var(--nw-fs-sm);
  cursor: pointer;
}

.field__op:hover {
  border-color: var(--nw-text);
}

.field__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-3);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.field__name {
  min-width: 0;
  color: var(--nw-text-2);
  overflow-wrap: anywhere;
}
</style>
