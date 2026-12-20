<script setup lang="ts">
/** 详情预览：在组件详情页的游戏画面示意中显示详情与第一张轮播图（示意图为自绘，不是游戏截图）。 */
import { useI18n } from 'vue-i18n'
import AppDialog from '../../../../../components/base/AppDialog.vue'
import GameMockup from '../../../../../components/domain/game-mockup/GameMockup.vue'
import RichView from '../../../../../components/domain/rich/RichView.vue'

defineProps<{ show: boolean; html: string; carousel: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <AppDialog :show="show" :title="t('editor.rich.previewTitle')" size="xl" @close="emit('close')">
    <GameMockup scene="itemDetail">
      <template v-if="carousel" #carousel>
        <img :src="carousel" alt="" class="preview__img" />
      </template>
      <template #detail>
        <div class="preview__detail">
          <RichView :html="html" />
        </div>
      </template>
    </GameMockup>
    <p class="preview__note">{{ t('editor.rich.previewNote') }}</p>
  </AppDialog>
</template>

<style scoped>
.preview__img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.preview__detail {
  height: 100%;
  overflow-y: auto;
  padding: 1cqw;
  background: var(--nw-on-color);
  scrollbar-width: thin;
}

.preview__detail :deep(.nw-rich-content),
.preview__detail :deep(.nw-rich-content.ql-container) {
  font-size: inherit;
  line-height: inherit;
}

.preview__note {
  margin: var(--nw-sp-2) 0 0;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
</style>
