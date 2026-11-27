<script setup lang="ts">
/** 激励专区横幅：每 5 秒切换（悬停暂停），圆点切换；没有横幅时显示“暂无活动”。 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { IncentiveBannerView } from '../../../../../shared/dto/incentive'

const props = defineProps<{ items: readonly IncentiveBannerView[] }>()
const emit = defineEmits<{ open: [url: string] }>()
const { t } = useI18n()
const index = ref(0)
const paused = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  timer = setInterval(() => {
    const n = props.items.length
    if (!paused.value && n > 1) index.value = (index.value + 1) % n
  }, 5000)
})
onBeforeUnmount(() => clearInterval(timer))
watch(
  () => props.items.length,
  () => (index.value = 0)
)
</script>

<template>
  <div class="banner" @mouseenter="paused = true" @mouseleave="paused = false">
    <template v-if="items.length">
      <TransitionGroup name="nw-fade">
        <button
          v-for="(b, i) in items"
          v-show="i === index"
          :key="b.image + i"
          type="button"
          class="banner__slide"
          :class="{ 'is-link': b.url }"
          @click="b.url && emit('open', b.url)"
        >
          <img :src="b.image" alt="" />
        </button>
      </TransitionGroup>
      <div v-if="items.length > 1" class="banner__dots">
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
    <p v-else class="banner__empty">{{ t('incentive.center.noBanner') }}</p>
  </div>
</template>

<style scoped>
.banner {
  position: relative;
  aspect-ratio: 7 / 2;
  overflow: hidden;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
}

.banner__slide {
  position: absolute;
  inset: 0;
  padding: 0;
  border: 0;
  background: none;
  cursor: default;
}

.banner__slide.is-link {
  cursor: pointer;
}

.banner__slide img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--nw-dur-slow) var(--nw-ease-out);
}

.banner:hover .banner__slide img {
  transform: scale(1.02);
}

.banner__dots {
  position: absolute;
  bottom: var(--nw-sp-2);
  left: 50%;
  display: flex;
  gap: 6px;
  transform: translateX(-50%);
}

.banner__dots button {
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

.banner__dots button.is-active {
  width: 20px;
  background: var(--nw-text);
}

.banner__empty {
  display: grid;
  place-items: center;
  height: 100%;
  margin: 0;
  color: var(--nw-text-3);
}
</style>
