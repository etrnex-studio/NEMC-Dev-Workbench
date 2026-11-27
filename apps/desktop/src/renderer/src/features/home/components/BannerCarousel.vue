<script setup lang="ts">
/** 活动轮播：自动播放（悬停暂停）、淡入切换、圆点切换；没有活动时显示“暂无活动”。 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import type { SquareBannerView } from '../../../../../shared/dto/community'

const props = defineProps<{ items: readonly SquareBannerView[] }>()
const emit = defineEmits<{ open: [banner: SquareBannerView] }>()
const { t } = useI18n()
const index = ref(0)
const paused = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

const go = (step: number) => {
  const n = props.items.length
  if (n) index.value = (index.value + step + n) % n
}

onMounted(() => {
  timer = setInterval(() => !paused.value && go(1), 5000)
})
onBeforeUnmount(() => clearInterval(timer))
watch(
  () => props.items.length,
  () => (index.value = 0)
)
</script>

<template>
  <div class="carousel" @mouseenter="paused = true" @mouseleave="paused = false">
    <template v-if="items.length">
      <TransitionGroup name="nw-fade">
        <button
          v-for="(b, i) in items"
          v-show="i === index"
          :key="b.image + i"
          type="button"
          class="carousel__slide"
          @click="emit('open', b)"
        >
          <img :src="b.image" alt="" />
        </button>
      </TransitionGroup>
      <template v-if="items.length > 1">
        <button
          type="button"
          class="carousel__arrow is-left"
          :aria-label="t('home.prev')"
          @click="go(-1)"
        >
          <ChevronLeft :size="18" />
        </button>
        <button
          type="button"
          class="carousel__arrow is-right"
          :aria-label="t('home.next')"
          @click="go(1)"
        >
          <ChevronRight :size="18" />
        </button>
        <div class="carousel__dots">
          <button
            v-for="(b, i) in items"
            :key="b.image + i"
            type="button"
            :class="{ 'is-active': i === index }"
            :aria-label="String(i + 1)"
            @click="index = i"
          />
        </div>
      </template>
    </template>
    <p v-else class="carousel__empty">{{ t('home.noBanner') }}</p>
  </div>
</template>

<style scoped>
.carousel {
  position: relative;
  aspect-ratio: 16 / 6;
  overflow: hidden;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
}

.carousel__slide {
  position: absolute;
  inset: 0;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}

.carousel__slide img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--nw-dur-slow) var(--nw-ease-out);
}

.carousel:hover .carousel__slide img {
  transform: scale(1.02);
}

.carousel__arrow {
  position: absolute;
  top: 50%;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 50%;
  background: var(--nw-scrim);
  color: var(--nw-text);
  opacity: 0;
  transform: translateY(-50%);
  cursor: pointer;
  transition: opacity var(--nw-dur) var(--nw-ease);
}

.carousel:hover .carousel__arrow {
  opacity: 1;
}

.carousel__arrow.is-left {
  left: var(--nw-sp-3);
}

.carousel__arrow.is-right {
  right: var(--nw-sp-3);
}

.carousel__dots {
  position: absolute;
  bottom: var(--nw-sp-3);
  left: 50%;
  display: flex;
  gap: 6px;
  transform: translateX(-50%);
}

.carousel__dots button {
  width: 8px;
  height: 8px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: var(--nw-text-3);
  cursor: pointer;
  transition:
    width var(--nw-dur) var(--nw-ease-out),
    background-color var(--nw-dur) var(--nw-ease);
}

.carousel__dots button.is-active {
  width: 20px;
  background: var(--nw-text);
}

.carousel__empty {
  display: grid;
  place-items: center;
  height: 100%;
  margin: 0;
  color: var(--nw-text-3);
}
</style>
