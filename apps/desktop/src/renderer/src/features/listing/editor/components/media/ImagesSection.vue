<script setup lang="ts">
/** 图片：槽位与尺寸来自 mc_consts，宽高必须完全一致（裁剪后上传）；资源中心首页轮播推广图 940×450，选填。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import type { ChannelSlot } from '../../../../../../../shared/dto/editor'
import ImageField from '../../../../../components/domain/ImageField.vue'
import { useEditorState } from '../../composables/use-editor-state'
import { useUploads } from '../../composables/use-uploads'
import { emptyMedia, type MediaState } from '../../model/form'
import { fitImage } from './fit-image'
import { imageSlots } from '../../model/options'
import FieldNote from '../shell/FieldNote.vue'
import SlotMockup from './SlotMockup.vue'
import { BANNER } from './sizes'
import { IMAGE_MAX_BYTES } from '../../../media-limits'

const { t } = useI18n()
const { env, form, vis, fieldError, link } = useEditorState()
/** 图标槽位：从项目进入时可以直接用项目封面。 */
const ICON_SLOT = 5
const usingCover = ref(false)
const uploads = useUploads()
const slots = computed(() => imageSlots(form, env))

// 每个槽位都要有状态对象，ImageField 才能写回
watch(
  slots,
  (list) => {
    for (const slot of list) form.channels[String(slot.id)] ??= emptyMedia()
  },
  { immediate: true }
)

const media = (slot: ChannelSlot): MediaState => form.channels[String(slot.id)] ?? emptyMedia()
const title = (slot: ChannelSlot) =>
  slot.notEnabled ? t('editor.media.iterationIcon', { title: slot.title }) : slot.title

function setUrl(target: MediaState, url: string): void {
  if (!url) Object.assign(target, emptyMedia())
}

/** 把项目封面按槽位尺寸铺满裁好后上传。 */
async function useCover(slot: ChannelSlot): Promise<void> {
  if (!link?.coverUrl) return
  usingCover.value = true
  try {
    const bytes = await fitImage(link.coverUrl, slot)
    if (bytes) await uploads.cropped(media(slot), slot)(bytes, 'cover.png')
  } finally {
    usingCover.value = false
  }
}
</script>

<template>
  <div class="media">
    <div class="media__grid">
      <div
        v-for="(slot, i) in slots"
        :key="slot.id"
        class="media__slot nw-rise"
        :style="{ '--i': i }"
      >
        <span class="media__title">
          <span><b v-if="slot.required" class="media__required">*</b>{{ title(slot) }}</span>
          <SlotMockup :slot-id="slot.id" :url="media(slot).url" />
        </span>
        <NButton
          v-if="slot.id === ICON_SLOT && link?.coverUrl"
          size="tiny"
          text
          type="primary"
          :loading="usingCover"
          @click="useCover(slot)"
        >
          {{ t('editor.project.useCover') }}
        </NButton>
        <ImageField
          :url="media(slot).url"
          :name="media(slot).name"
          :width="slot.width"
          :height="slot.height"
          :max-bytes="IMAGE_MAX_BYTES"
          :max-height="180"
          :upload="uploads.cropped(media(slot), slot)"
          @update:url="(url: string) => setUrl(media(slot), url)"
        />
      </div>
    </div>
    <FieldNote :text="fieldError('images') ?? ''" tone="error" />
    <div v-if="vis.banner" class="media__banner">
      <h3 class="media__heading">
        {{ t('editor.media.banner') }}
        <SlotMockup slot-id="banner" :url="form.banner.url" />
      </h3>
      <ImageField
        class="media__banner-field"
        :url="form.banner.url"
        :name="form.banner.name"
        :width="BANNER.width"
        :height="BANNER.height"
        :max-bytes="IMAGE_MAX_BYTES"
        :max-height="200"
        :upload="uploads.cropped(form.banner, BANNER)"
        @update:url="(url: string) => setUrl(form.banner, url)"
      />
    </div>
  </div>
</template>

<style scoped>
.media {
  display: grid;
  gap: var(--nw-sp-3);
}

.media__grid {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: flex-start;
  gap: var(--nw-sp-4) var(--nw-sp-5);
}

.media__slot {
  display: grid;
  justify-items: center;
  gap: var(--nw-sp-2);
  align-content: start;
}

.media__title {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: var(--nw-sp-2);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.media__banner {
  display: grid;
  justify-items: center;
  gap: var(--nw-sp-3);
}

.media__banner-field {
  /* 与推广图框同宽：最大高度 200 按 940×450 的比例 */
  width: min(100%, 418px);
}

.media__required {
  margin-right: 2px;
  color: var(--nw-error);
}

.media__heading {
  display: flex;
  align-items: baseline;
  gap: var(--nw-sp-2);
  justify-self: stretch;
  margin: var(--nw-sp-3) 0 0;
  padding-top: var(--nw-sp-3);
  border-top: 1px solid var(--nw-border);
  font-size: var(--nw-fs);
  font-weight: 600;
}
</style>
