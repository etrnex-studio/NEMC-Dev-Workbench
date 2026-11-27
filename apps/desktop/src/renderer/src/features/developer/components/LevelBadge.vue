<script setup lang="ts">
/** 等级图标：网页端的等级图片是平台静态资源，这里按阶自备图标与颜色；第 4、5 阶用大图标。 */
import { computed, type Component } from 'vue'
import { Crown, Gem, Hammer, Shield, Sprout } from 'lucide-vue-next'

const props = withDefaults(defineProps<{ classNo: number; small?: boolean }>(), { small: false })

const ICONS: readonly Component[] = [Sprout, Hammer, Shield, Gem, Crown]
const TONES = ['cyan', 'info', 'primary', 'purple', 'warning'] as const

const index = computed(() => Math.min(Math.max(props.classNo, 1), 5) - 1)
const icon = computed(() => ICONS[index.value] ?? Sprout)
const big = computed(() => !props.small && props.classNo >= 4)
const style = computed(() => {
  const tone = TONES[index.value] ?? 'primary'
  return { '--badge-tone': `var(--nw-${tone})`, '--badge-soft': `var(--nw-${tone}-soft)` }
})
</script>

<template>
  <span class="badge" :class="{ 'is-small': small, 'is-big': big }" :style="style">
    <component :is="icon" :size="small ? 16 : big ? 34 : 28" />
  </span>
</template>

<style scoped>
.badge {
  display: inline-grid;
  place-items: center;
  width: 56px;
  height: 56px;
  flex: none;
  border-radius: var(--nw-radius-lg);
  background: var(--badge-soft);
  color: var(--badge-tone);
  box-shadow: inset 0 0 0 1px var(--badge-soft);
}

.badge.is-big {
  width: 68px;
  height: 68px;
}

.badge.is-small {
  width: 28px;
  height: 28px;
  border-radius: var(--nw-radius-md);
}
</style>
