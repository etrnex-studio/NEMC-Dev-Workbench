<script setup lang="ts">
/** 反馈图片的放大浏览：左右切换，键盘方向键同样可用。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import AppDialog from '../../../components/base/AppDialog.vue'

const props = defineProps<{ preview: { images: readonly string[]; index: number } | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const index = ref(0)
const total = computed(() => props.preview?.images.length ?? 0)
const current = computed(() => props.preview?.images[index.value] ?? '')

function step(delta: number): void {
  if (total.value) index.value = (index.value + delta + total.value) % total.value
}

watch(
  () => props.preview,
  (p) => void (index.value = p?.index ?? 0)
)
</script>

<template>
  <AppDialog
    :show="preview !== null"
    :title="t('community.images.title')"
    size="lg"
    @close="emit('close')"
  >
    <div
      class="preview"
      tabindex="0"
      @keydown.left.prevent="step(-1)"
      @keydown.right.prevent="step(1)"
    >
      <Transition name="nw-fade" mode="out-in">
        <img :key="current" class="preview__image" :src="current" alt="" />
      </Transition>
    </div>
    <template v-if="total > 1" #action>
      <div class="preview__nav">
        <NButton size="small" @click="step(-1)"><ChevronLeft :size="16" /></NButton>
        <span>{{ t('community.images.count', { index: index + 1, total }) }}</span>
        <NButton size="small" @click="step(1)"><ChevronRight :size="16" /></NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.preview {
  display: grid;
  place-items: center;
  min-height: 240px;
  outline: none;
}

.preview__image {
  max-width: 100%;
  max-height: 60vh;
  border-radius: var(--nw-radius-md);
}

.preview__nav {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--nw-sp-3);
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
}
</style>
