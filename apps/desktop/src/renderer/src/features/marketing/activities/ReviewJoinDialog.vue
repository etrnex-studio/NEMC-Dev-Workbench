<script setup lang="ts">
/** 作品活动的“添加申请”：作品介绍必填，3 个宣传图片位、1 个宣传视频位；提交后不能撤销。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NForm, NFormItem } from 'naive-ui'
import type { ActivityCandidate, UploadRef } from '../../../../../shared/dto/marketing'
import UploadSlot from '../../../components/domain/UploadSlot.vue'
import RichEditor from '../../../components/domain/rich/RichEditor.vue'
import { useRichImageDrop } from '../../../components/domain/rich/use-rich-image-drop'
import { richEmpty } from '../../../components/domain/rich/rich-length'
import { useRequest } from '../../../composables/use-request'
import { activitiesApi } from './activities-api'
import AppDialog from '../../../components/base/AppDialog.vue'

const props = defineProps<{
  target: { activityId: string; moduleId: string; item: ActivityCandidate } | null
  /** 运营配置的视频上传说明；为空时显示默认说明。 */
}>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t } = useI18n()
const { run } = useRequest()
const uploadRichImage = async () =>
  (await run(() => activitiesApi.upload('image')))?.previewUrl || undefined
const uploadRichImageFile = useRichImageDrop(
  async (input) =>
    (await run(() => activitiesApi.uploadRichImageData(input)))?.previewUrl || undefined
)
// 网页端固定 3 个图片位
const IMAGE_SLOTS = 3

const intro = ref('')
const images = ref<(UploadRef | null)[]>(Array(IMAGE_SLOTS).fill(null))
const video = ref<UploadRef | null>(null)
// 正在上传的位置：图片为序号，视频为 'video'
const busy = ref<number | 'video' | null>(null)
const complete = computed(() => !richEmpty(intro.value) && busy.value === null)

async function uploadImage(slot: number): Promise<void> {
  busy.value = slot
  try {
    const uploaded = await run(() => activitiesApi.upload('image'))
    if (uploaded) images.value = images.value.map((v, i) => (i === slot ? uploaded : v))
  } finally {
    busy.value = null
  }
}

async function uploadVideo(): Promise<void> {
  busy.value = 'video'
  try {
    video.value = (await run(() => activitiesApi.upload('video'))) ?? video.value
  } finally {
    busy.value = null
  }
}

const removeImage = (slot: number) =>
  (images.value = images.value.map((v, i) => (i === slot ? null : v)))

async function submit(): Promise<void> {
  const target = props.target
  if (!target || !complete.value) return
  const request = {
    activityId: target.activityId,
    moduleId: target.moduleId,
    itemId: target.item.itemId,
    introHtml: intro.value,
    imageIds: images.value.filter((i): i is UploadRef => i !== null).map((i) => i.uploadId),
    videoId: video.value?.uploadId ?? null
  }
  const joined = await run(
    () => activitiesApi.joinReview(request),
    t('marketing.moduleActivity.submitted')
  )
  if (joined !== undefined) emit('done')
}

watch(
  () => props.target,
  () => {
    intro.value = ''
    images.value = Array(IMAGE_SLOTS).fill(null)
    video.value = null
  }
)
</script>

<template>
  <AppDialog
    :show="target !== null"
    :title="t('marketing.moduleActivity.joinTitle')"
    size="xl"
    :mask-closable="false"
    @close="emit('close')"
  >
    <p v-if="target" class="notice">
      {{ t('marketing.moduleActivity.joinNotice', { name: target.item.itemName }) }}
    </p>
    <NForm
      label-placement="left"
      label-width="120"
      size="small"
      :show-feedback="false"
      class="form"
    >
      <NFormItem :label="t('marketing.moduleActivity.intro')" required>
        <RichEditor
          v-model:html="intro"
          compact
          :placeholder="t('marketing.moduleActivity.introPlaceholder')"
          :upload-image="uploadRichImage"
          :upload-image-file="uploadRichImageFile"
        />
      </NFormItem>
      <NFormItem :label="t('marketing.moduleActivity.images')">
        <div class="stack">
          <div class="slots">
            <UploadSlot
              v-for="(img, i) in images"
              :key="i"
              kind="image"
              :preview-url="img?.previewUrl"
              :file-name="img?.fileName"
              :loading="busy === i"
              @pick="uploadImage(i)"
              @remove="removeImage(i)"
            />
          </div>
          <small>{{ t('marketing.moduleActivity.imageRule') }}</small>
        </div>
      </NFormItem>
      <NFormItem :label="t('marketing.moduleActivity.video')">
        <div class="stack">
          <UploadSlot
            kind="video"
            :ratio="16 / 9"
            :width="240"
            :file-name="video?.fileName"
            :loading="busy === 'video'"
            @pick="uploadVideo"
            @remove="video = null"
          />
          <small>{{ t('marketing.moduleActivity.videoRule') }}</small>
          <small>{{ t('marketing.moduleActivity.uploadTip') }}</small>
        </div>
      </NFormItem>
    </NForm>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('marketing.moduleActivity.later') }}</NButton>
        <NButton type="primary" :disabled="!complete" @click="submit">{{
          t('marketing.common.confirm')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.notice {
  margin: 0 0 var(--nw-sp-4);
  color: var(--nw-text-2);
}

.form {
  display: grid;
  gap: var(--nw-sp-4);
}

.stack {
  display: grid;
  gap: var(--nw-sp-2);
}

.stack small {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.slots {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-3);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
