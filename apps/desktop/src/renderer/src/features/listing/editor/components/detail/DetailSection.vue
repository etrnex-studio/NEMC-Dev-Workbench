<script setup lang="ts">
/** 详情信息：必填，不超过 1000 字；新版可以在游戏画面示意中预览；材质光影要求使用实机截图。 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import RichEditor from '../../../../../components/domain/rich/RichEditor.vue'
import { useEditorState } from '../../composables/use-editor-state'
import { useUploads } from '../../composables/use-uploads'
import { INFO_LIMIT } from '../../../../../../../shared/editor'
import FieldNote from '../shell/FieldNote.vue'
import PreviewDialog from './PreviewDialog.vue'

const { t } = useI18n()
const { env, form, fieldError } = useEditorState()
const uploads = useUploads()
const previewing = ref(false)
const error = computed(() => fieldError('info'))
const carousel = computed(() => form.channels['1001']?.url ?? '')

const uploadImage = async () => (await uploads.richImage())?.previewUrl || undefined
const uploadImageFile = async (file: File) =>
  (await uploads.richImageDrop(file))?.previewUrl || undefined
</script>

<template>
  <div class="detail">
    <RichEditor
      v-model:html="form.info"
      :limit="INFO_LIMIT"
      :placeholder="t('editor.detail.placeholder')"
      :invalid="Boolean(error)"
      :previewable="env.variant === 'new'"
      :upload-image="uploadImage"
      :upload-image-file="uploadImageFile"
      @preview="previewing = true"
    />
    <FieldNote v-if="error" :text="error" tone="error" />
    <PreviewDialog
      :show="previewing"
      :html="form.info"
      :carousel="carousel"
      @close="previewing = false"
    />
  </div>
</template>

<style scoped>
.detail {
  display: grid;
  gap: var(--nw-sp-1);
}
</style>
