<script setup lang="ts">
/** 编辑页图片、视频板块标题栏上的“一键生成占位图/视频”：生成后走与手动上传相同的流程。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import PlaceholderButton from '../../../../../components/domain/PlaceholderButton.vue'
import { usePlaceholders, type PlaceholderSlot } from '../../../../../composables/use-placeholders'
import { useRequest } from '../../../../../composables/use-request'
import { useEditorState } from '../../composables/use-editor-state'
import { useUploads } from '../../composables/use-uploads'
import { editorApi } from '../../editor-api'
import { emptyMedia, type MediaState } from '../../model/form'
import { imageSlots } from '../../model/options'
import { BANNER, COVER } from './sizes'

const props = defineProps<{ kind: 'images' | 'video' }>()
const { t } = useI18n()
const message = useMessage()
const { run } = useRequest()
const { env, form, vis } = useEditorState()
const uploads = useUploads()
const placeholders = usePlaceholders()
// 标题优先用组件名称，未填写时用资源包的文件名（去掉扩展名）
const names = computed(() => [form.name, form.pack?.name.replace(/\.[^.]+$/, '') ?? ''])

function slotOf(target: MediaState, size: { width: number; height: number }): PlaceholderSlot {
  return { ...size, filled: target.ref !== null, upload: uploads.cropped(target, size) }
}

function imageTargets(): PlaceholderSlot[] {
  const list = imageSlots(form, env).map((slot) => {
    const key = String(slot.id)
    form.channels[key] ??= emptyMedia()
    return slotOf(form.channels[key], slot)
  })
  return vis.value.banner ? [...list, slotOf(form.banner, BANNER)] : list
}

async function uploadVideo(bytes: Uint8Array, fileName: string): Promise<boolean> {
  const result = await run(() => editorApi.uploadVideoData({ bytes, fileName }))
  if (!result) return false
  if (result.status === 'rejected') {
    const { problem, width, height } = result
    message.error(t(`editor.video.problems.${problem}`, { width, height }))
    return false
  }
  form.video = {
    ref: { kind: 'upload', uploadId: result.upload.uploadId },
    url: result.upload.previewUrl,
    name: result.upload.fileName
  }
  return true
}

const busy = computed(() => placeholders.busy.value === props.kind)

function generate(): void {
  if (props.kind === 'images') void placeholders.images(names.value, imageTargets())
  else void placeholders.video(names.value, uploadVideo, slotOf(form.cover, COVER))
}
</script>

<template>
  <PlaceholderButton
    :label="t(kind === 'images' ? 'placeholder.images' : 'placeholder.video')"
    :loading="busy"
    :disabled="placeholders.busy.value !== null && !busy"
    @click="generate"
  />
</template>
