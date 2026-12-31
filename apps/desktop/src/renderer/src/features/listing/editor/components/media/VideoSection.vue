<script setup lang="ts">
/** 视频与封面：mp4（H.264）、16:9、不超过 90 秒与 50MB；封面 992×558；两者必须同时上传或同时为空。 */
import { useI18n } from 'vue-i18n'
import ImageField from '../../../../../components/domain/ImageField.vue'
import UploadSlot from '../../../../../components/domain/UploadSlot.vue'
import { useEditorState } from '../../composables/use-editor-state'
import { useUploads } from '../../composables/use-uploads'
import { emptyMedia } from '../../../../../../../shared/editor'
import FieldNote from '../shell/FieldNote.vue'
import { COVER } from './sizes'
import { IMAGE_MAX_BYTES } from '../../../media-limits'

const { t } = useI18n()
const { form, fieldError } = useEditorState()
const uploads = useUploads()
const rules = ['codec', 'audio', 'ratio', 'size', 'duration'] as const
</script>

<template>
  <div class="video">
    <div class="video__row">
      <div class="video__cell">
        <span class="video__title">{{ t('editor.video.video') }}</span>
        <UploadSlot
          kind="video"
          :file-name="form.video.ref ? form.video.name || t('editor.video.kept') : ''"
          :loading="uploads.busy.value === 'video'"
          :ratio="16 / 9"
          :width="240"
          droppable
          :accept="['mp4']"
          @pick="uploads.video(form.video)"
          @drop="(file: File) => uploads.videoDrop(form.video, file)"
          @remove="form.video = emptyMedia()"
        />
        <ul class="video__rules">
          <li v-for="rule in rules" :key="rule">{{ t(`editor.video.rules.${rule}`) }}</li>
        </ul>
        <FieldNote :text="fieldError('video') ?? ''" tone="error" />
      </div>
      <div class="video__cell">
        <span class="video__title">{{ t('editor.video.cover') }}</span>
        <ImageField
          class="video__cover"
          :url="form.cover.url"
          :name="form.cover.name"
          :width="COVER.width"
          :height="COVER.height"
          :max-bytes="IMAGE_MAX_BYTES"
          :max-height="135"
          :upload="uploads.cropped(form.cover, COVER)"
          @update:url="(url: string) => !url && (form.cover = emptyMedia())"
        />
        <FieldNote :text="fieldError('cover') ?? ''" tone="error" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.video {
  display: grid;
  gap: var(--nw-sp-3);
}

.video__row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--nw-sp-6);
}

.video__cell {
  display: grid;
  justify-items: center;
  gap: var(--nw-sp-2);
  align-content: start;
}

.video__cover {
  /* 与封面框同宽：最大高度 135 按 992×558 的比例 */
  width: min(100%, 240px);
}

.video__title {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.video__rules {
  justify-self: start;
  margin: 0;
  padding-left: 18px;
  font-size: var(--nw-fs-xs);
  line-height: 1.7;
  color: var(--nw-text-3);
}
</style>
