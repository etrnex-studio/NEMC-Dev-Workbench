<script setup lang="ts">
/** 攻略编辑：标题不超过 16 字，内容不超过 1500 字、图片不超过 5 张；关闭时有未保存的修改先确认。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, useMessage } from 'naive-ui'
import AppDialog from '../../../../../components/base/AppDialog.vue'
import RichEditor from '../../../../../components/domain/rich/RichEditor.vue'
import {
  richEmpty,
  richImageCount,
  richLength
} from '../../../../../components/domain/rich/rich-length'
import { useConfirm } from '../../../../../composables/use-confirm'
import { useUploads } from '../../composables/use-uploads'
import { GUIDE_IMAGE_LIMIT, GUIDE_LIMIT } from '../../model/validate'

export interface GuideDraftValue {
  title: string
  /** 攻略内容（HTML）。 */
  html: string
}

const props = defineProps<{
  /** null 表示关闭；isNew 表示尚未保存过的攻略。 */
  target: { value: GuideDraftValue; isNew: boolean } | null
  busy: boolean
}>()
const emit = defineEmits<{ close: []; confirm: [value: GuideDraftValue] }>()
const { t } = useI18n()
const message = useMessage()
const confirm = useConfirm()
const uploads = useUploads()
const title = ref('')
const html = ref('')

watch(
  () => props.target,
  (target) => {
    title.value = target?.value.title ?? ''
    html.value = target?.value.html ?? ''
  }
)

const dirty = computed(
  () =>
    title.value !== (props.target?.value.title ?? '') ||
    html.value !== (props.target?.value.html ?? '')
)

const uploadImage = async () => (await uploads.richImage())?.previewUrl || undefined
const uploadImageFile = async (file: File) =>
  (await uploads.richImageDrop(file))?.previewUrl || undefined

async function close(): Promise<void> {
  if (props.target?.isNew && (title.value || !richEmpty(html.value))) {
    if (!(await confirm({ content: t('editor.guide.closeNew') }))) return
  } else if (!props.target?.isNew && dirty.value) {
    if (!(await confirm({ content: t('editor.guide.closeEdited') }))) return
  }
  emit('close')
}

function guideError(): string | null {
  const images = richImageCount(html.value)
  if (!title.value.trim()) return t('editor.guide.titleEmpty')
  if (richEmpty(html.value)) return t('editor.guide.contentEmpty')
  if (images > GUIDE_IMAGE_LIMIT) return t('editor.guide.tooManyImages', { count: images })
  return richLength(html.value) > GUIDE_LIMIT ? t('editor.rules.infoTooLong') : null
}

function submit(): void {
  if (props.busy) return void message.warning(t('editor.guide.busy'))
  const error = guideError()
  if (error) return void message.error(error)
  emit('confirm', { title: title.value.trim(), html: html.value })
}
</script>

<template>
  <AppDialog
    :show="target !== null"
    :title="t('editor.guide.dialogTitle')"
    size="xl"
    :mask-closable="false"
    @close="close"
  >
    <div class="guide">
      <NInput
        v-model:value="title"
        :maxlength="16"
        show-count
        :placeholder="t('editor.guide.titlePlaceholder')"
      />
      <RichEditor
        v-model:html="html"
        toolset="guide"
        :limit="GUIDE_LIMIT"
        :image-limit="GUIDE_IMAGE_LIMIT"
        :upload-image="uploadImage"
        :upload-image-file="uploadImageFile"
        :placeholder="t('editor.guide.contentPlaceholder')"
      />
    </div>
    <template #action>
      <div class="actions">
        <NButton @click="close">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="busy" @click="submit">
          {{ t('editor.common.confirm') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.guide {
  display: grid;
  gap: var(--nw-sp-3);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
