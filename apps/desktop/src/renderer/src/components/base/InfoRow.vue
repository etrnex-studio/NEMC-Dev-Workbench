<script setup lang="ts">
/**
 * 一行键值：放在 InfoRows 里。值用默认插槽；path 给出时先显示单行等宽路径（放不下时滚动），插槽内容跟在后面。
 * hint 为补充说明，放在值后面的帮助提示里，不占正文。
 */
import HelpTip from './HelpTip.vue'
import MarqueeText from './MarqueeText.vue'

defineProps<{ label: string; path?: string | null; hint?: string }>()
</script>

<template>
  <span class="info-row__label">{{ label }}</span>
  <div class="info-row__value nw-selectable">
    <MarqueeText v-if="path" class="info-row__path" :text="path" :title="path" />
    <slot />
    <HelpTip v-if="hint" :text="hint" />
  </div>
</template>

<style scoped>
.info-row__label {
  color: var(--nw-text-3);
}

.info-row__value {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
  color: var(--nw-text-2);
}

.info-row__path {
  flex: 0 1 auto;
  min-width: 0;
  font-family: var(--nw-mono);
}
</style>
