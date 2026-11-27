<script setup lang="ts">
/**
 * 图片与视频：每个图片槽位固定尺寸并强制裁剪；视频为 mp4（≤50MB、H.264、16:9），封面 992×558。
 * 视频与封面必须成对，校验在表单提交时进行。
 */
import { isOk } from '@workbench/shared'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, useMessage } from 'naive-ui'
import type { ResourceImageSlot } from '../../../../../../../shared/dto/resources'
import ImageField from '../../../../../components/domain/ImageField.vue'
import PlaceholderButton from '../../../../../components/domain/PlaceholderButton.vue'
import UploadSlot from '../../../../../components/domain/UploadSlot.vue'
import { usePlaceholders, type PlaceholderSlot } from '../../../../../composables/use-placeholders'
import { useRequest } from '../../../../../composables/use-request'
import { IMAGE_MAX_BYTES } from '../../../media-limits'
import { resourcesApi } from '../../resources-api'
import type { VideoValue } from './combo-form'

const props = defineProps<{
  /** 占位图标题的候选：整合包名称，其次核心资源名称。 */
  name: readonly string[]
  slots: readonly ResourceImageSlot[]
  images: Record<number, string>
  video: VideoValue
}>()
const emit = defineEmits<{
  'update:images': [images: Record<number, string>]
  'update:video': [video: VideoValue]
}>()
const { t } = useI18n()
const message = useMessage()
const { run, failureText } = useRequest()
const uploadingVideo = ref(false)
const COVER = { width: 992, height: 558 }

const upload =
  ({ width, height }: { width: number; height: number }) =>
  (bytes: Uint8Array, fileName: string) =>
    run(() => resourcesApi.uploadImage({ bytes, fileName, width, height }))

function setImage(id: number, url: string): void {
  emit('update:images', { ...props.images, [id]: url })
}

const VIDEO_ERRORS: Readonly<Record<string, string>> = {
  video_codec: 'resources.combo.video.codec',
  video_ratio: 'resources.combo.video.ratio'
}

const placeholders = usePlaceholders()

/** 一键生成占位图：逐张上传，每张成功后立即写回，避免后一张覆盖前一张的结果。 */
function generateImages(): void {
  let next = { ...props.images }
  const targets: PlaceholderSlot[] = props.slots.map((slot) => ({
    width: slot.width,
    height: slot.height,
    filled: Boolean(next[slot.id]),
    upload: async (bytes, fileName) => {
      const result = await upload(slot)(bytes, fileName)
      if (result) {
        next = { ...next, [slot.id]: result.url }
        emit('update:images', next)
      }
      return result
    }
  }))
  void placeholders.images(props.name, targets)
}

function generateVideo(): void {
  let next = { ...props.video }
  const sendVideo = async (bytes: Uint8Array, fileName: string): Promise<boolean> => {
    const result = await resourcesApi.uploadVideoData(bytes, fileName)
    if (!isOk(result)) {
      showVideoError(result)
      return false
    }
    next = { ...next, url: result.value.url, name: result.value.fileName, size: result.value.size }
    emit('update:video', next)
    return true
  }
  const cover: PlaceholderSlot = {
    ...COVER,
    filled: Boolean(next.coverUrl),
    upload: async (bytes, fileName) => {
      const result = await upload(COVER)(bytes, fileName)
      if (result) {
        next = { ...next, coverUrl: result.url }
        emit('update:video', next)
      }
      return result
    }
  }
  void placeholders.video(props.name, sendVideo, cover)
}

function showVideoError(result: Parameters<typeof failureText>[0]): void {
  const key = result.code ? VIDEO_ERRORS[result.code] : undefined
  const text = key ? t(key) : failureText(result)
  if (text) message.error(text)
}

async function pickVideo(): Promise<void> {
  uploadingVideo.value = true
  try {
    const result = await resourcesApi.uploadVideo()
    if (!isOk(result)) return showVideoError(result)
    const { url, fileName, size } = result.value
    emit('update:video', { ...props.video, url, name: fileName, size })
  } finally {
    uploadingVideo.value = false
  }
}
</script>

<template>
  <NCard id="combo-sec-images" :title="t('resources.combo.images.title')" size="small">
    <template #header-extra>
      <PlaceholderButton
        :label="t('placeholder.images')"
        :loading="placeholders.busy.value === 'images'"
        :disabled="!slots.length || placeholders.busy.value === 'video'"
        @click="generateImages"
      />
    </template>
    <p v-if="!slots.length" class="tip">{{ t('resources.combo.images.none') }}</p>
    <div class="grid">
      <div v-for="(slot, i) in slots" :key="slot.id" class="cell nw-rise" :style="{ '--i': i }">
        <span class="cell__title" :class="{ 'is-required': slot.required }">{{ slot.title }}</span>
        <ImageField
          :url="images[slot.id] ?? ''"
          name=""
          :width="slot.width"
          :height="slot.height"
          :max-bytes="IMAGE_MAX_BYTES"
          :max-height="160"
          :upload="upload(slot)"
          @update:url="(url: string) => setImage(slot.id, url)"
        />
      </div>
    </div>
  </NCard>
  <NCard id="combo-sec-video" :title="t('resources.combo.video.title')" size="small">
    <template #header-extra>
      <PlaceholderButton
        :label="t('placeholder.video')"
        :loading="placeholders.busy.value === 'video'"
        :disabled="placeholders.busy.value === 'images'"
        @click="generateVideo"
      />
    </template>
    <div class="grid">
      <div class="cell">
        <span class="cell__title">{{ t('resources.combo.video.video') }}</span>
        <UploadSlot
          kind="video"
          :file-name="video.name || (video.url ? video.url : '')"
          :loading="uploadingVideo"
          :ratio="16 / 9"
          :width="240"
          @pick="pickVideo"
          @remove="emit('update:video', { ...video, url: '', name: '', size: 0 })"
        />
      </div>
      <div class="cell">
        <span class="cell__title">{{ t('resources.combo.video.cover') }}</span>
        <ImageField
          :url="video.coverUrl"
          name=""
          :width="COVER.width"
          :height="COVER.height"
          :max-bytes="IMAGE_MAX_BYTES"
          :max-height="135"
          :upload="upload(COVER)"
          @update:url="(url: string) => emit('update:video', { ...video, coverUrl: url })"
        />
      </div>
    </div>
  </NCard>
</template>

<style scoped>
.tip {
  margin: 0 0 var(--nw-sp-3);
  white-space: pre-line;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: var(--nw-sp-4);
}

/* 不能叫 .slot：作用域样式会落到 UploadSlot 的根元素（同名 .slot）上，把内容顶到上方 */
.cell {
  display: grid;
  gap: var(--nw-sp-2);
  align-content: start;
}

.cell__title {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.cell__title.is-required::before {
  content: '*';
  margin-right: 2px;
  color: var(--nw-error);
}
</style>
