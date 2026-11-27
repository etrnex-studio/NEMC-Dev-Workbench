<script setup lang="ts">
/**
 * 单个上传位：空时显示加号与提示，上传后显示预览（图片）或文件名（视频、文件），悬停可更换或移除。
 * droppable 时可以把文件拖入框内，扩展名不符的直接提示，其余校验由调用方完成。
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSpin, useMessage } from 'naive-ui'
import { FileArchive, Film, ImagePlus, RefreshCw, X } from 'lucide-vue-next'

type SlotKind = 'image' | 'video' | 'file'

const props = withDefaults(
  defineProps<{
    kind: SlotKind
    previewUrl?: string
    fileName?: string
    /** 文件大小等补充说明，显示在文件名下方。 */
    detail?: string
    loading?: boolean
    /** 宽高比，例如 4 / 3；文件默认为正方形。 */
    ratio?: number
    width?: number
    droppable?: boolean
    /** 允许拖入的扩展名（不含点）；为空时不限。 */
    accept?: readonly string[]
  }>(),
  {
    previewUrl: '',
    fileName: '',
    detail: '',
    loading: false,
    ratio: undefined,
    width: undefined,
    droppable: false,
    accept: () => []
  }
)
const emit = defineEmits<{ pick: []; remove: []; drop: [file: File] }>()
const { t } = useI18n()
const message = useMessage()
const dragging = ref(false)

const ICONS = { image: ImagePlus, video: Film, file: FileArchive } as const
const box = computed(() => ({
  width: `${props.width ?? (props.kind === 'file' ? 150 : 170)}px`,
  aspectRatio: String(props.ratio ?? (props.kind === 'file' ? 1 : 4 / 3))
}))
const hint = computed(() => {
  if (props.kind === 'video')
    return t(props.droppable ? 'imageField.dropVideo' : 'imageField.pickVideo')
  if (props.kind === 'file') return t('imageField.dropFile')
  return t(props.droppable ? 'imageField.pick' : 'imageField.pickShort')
})

function onDragOver(): void {
  if (props.droppable && !props.loading) dragging.value = true
}

function onDrop(e: DragEvent): void {
  dragging.value = false
  if (!props.droppable || props.loading) return
  const file = e.dataTransfer?.files[0]
  if (!file) return
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (props.accept.length && !props.accept.includes(ext)) {
    return void message.error(t('imageField.badExtension', { list: props.accept.join('、') }))
  }
  emit('drop', file)
}
</script>

<template>
  <div
    class="slot"
    :class="{ 'is-filled': fileName, 'is-dragging': dragging }"
    :style="box"
    role="button"
    tabindex="0"
    @click="!fileName && !loading && emit('pick')"
    @keydown.enter="!loading && emit('pick')"
    @dragover.prevent="onDragOver"
    @dragleave="dragging = false"
    @drop.prevent="onDrop"
  >
    <NSpin v-if="loading" size="small" />
    <template v-else-if="fileName">
      <img v-if="previewUrl" :src="previewUrl" alt="" class="slot__img" />
      <div v-else class="slot__file">
        <component :is="ICONS[kind]" :size="22" />
        <span class="slot__name">{{ fileName }}</span>
        <small v-if="detail">{{ detail }}</small>
      </div>
      <div class="slot__mask">
        <button type="button" :aria-label="t('imageField.replace')" @click.stop="emit('pick')">
          <RefreshCw :size="14" />
        </button>
        <button type="button" :aria-label="t('imageField.remove')" @click.stop="emit('remove')">
          <X :size="14" />
        </button>
      </div>
    </template>
    <div v-else class="slot__empty">
      <component :is="ICONS[kind]" :size="22" />
      <span>{{ hint }}</span>
      <small v-if="accept.length">{{ accept.map((e) => `.${e}`).join(' ') }}</small>
    </div>
  </div>
</template>

<style scoped>
.slot {
  position: relative;
  display: grid;
  place-items: center;
  max-width: 100%;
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

.slot:hover,
.slot:focus-visible,
.slot.is-dragging {
  border-color: var(--nw-primary);
  background: var(--nw-bg-raised);
  color: var(--nw-text-2);
  outline: none;
}

.slot.is-dragging {
  border-style: solid;
  background: var(--nw-primary-soft);
}

.slot.is-filled {
  border-style: solid;
  cursor: default;
}

.slot__empty,
.slot__file {
  display: grid;
  justify-items: center;
  gap: 4px;
  padding: var(--nw-sp-2);
  font-size: var(--nw-fs-xs);
  text-align: center;
  word-break: break-all;
}

.slot__empty small,
.slot__file small {
  color: var(--nw-text-3);
}

.slot__file {
  color: var(--nw-text-2);
}

.slot__name {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.slot__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  animation: nw-rise var(--nw-dur-slow) var(--nw-ease-out) both;
}

.slot__mask {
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

.slot:hover .slot__mask,
.slot:focus-within .slot__mask {
  opacity: 1;
}

.slot__mask button {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 1px solid var(--nw-border-strong);
  border-radius: 50%;
  background: var(--nw-bg-overlay);
  color: var(--nw-text);
  cursor: pointer;
}

.slot__mask button:hover {
  border-color: var(--nw-text);
}
</style>
