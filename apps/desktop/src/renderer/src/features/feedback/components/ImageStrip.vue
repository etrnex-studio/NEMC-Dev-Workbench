<script setup lang="ts">
/**
 * 反馈图片的缩略图；点击后由父组件打开预览。给出 limit 时只排一行：多出的图片收成“+N”，
 * 点它从第一张隐藏的图片开始预览（表格里用，行高不随图片数量变化）。
 */
import { computed } from 'vue'

const props = defineProps<{ images: readonly string[]; limit?: number }>()
const emit = defineEmits<{ open: [index: number] }>()

const shown = computed(() => (props.limit ? props.images.slice(0, props.limit) : props.images))
const more = computed(() => props.images.length - shown.value.length)
const moreText = computed(() => `+${more.value}`)
</script>

<template>
  <div class="strip" :class="{ 'is-single': limit }">
    <button
      v-for="(src, i) in shown"
      :key="i"
      type="button"
      class="strip__thumb nw-pressable"
      @click="emit('open', i)"
    >
      <img :src="src" alt="" />
    </button>
    <button
      v-if="more > 0"
      type="button"
      class="strip__thumb strip__more nw-pressable"
      @click="emit('open', shown.length)"
    >
      {{ moreText }}
    </button>
  </div>
</template>

<style scoped>
.strip {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-1);
}

.strip.is-single {
  flex-wrap: nowrap;
}

.strip__thumb {
  flex: none;
  width: 40px;
  height: 40px;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-raised);
  cursor: zoom-in;
}

.strip__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.strip__more {
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
}
</style>
