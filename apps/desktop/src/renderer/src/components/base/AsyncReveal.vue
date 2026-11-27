<script setup lang="ts">
/**
 * 异步内容：数据到达前显示轻量占位（延迟出现，快速返回时不闪），到达后内容淡入；
 * 外框高度随内容平滑过渡，后面的卡片不会突然跳动。各层沿用外层网格的间距，包进来的元素之间间距不变。
 */
import { ref } from 'vue'
import { useHeightTween } from '../../composables/use-height-tween'

withDefaults(defineProps<{ ready: boolean; placeholderHeight?: number }>(), {
  placeholderHeight: 56
})
const outer = ref<HTMLElement | null>(null)
const inner = ref<HTMLElement | null>(null)
useHeightTween(outer, inner)
</script>

<template>
  <div ref="outer" class="reveal">
    <div ref="inner" class="reveal__layer">
      <Transition name="nw-reveal" mode="out-in">
        <div v-if="ready" key="content" class="reveal__layer">
          <slot />
        </div>
        <div v-else key="placeholder" class="reveal__layer" aria-hidden="true">
          <slot name="placeholder">
            <div class="reveal__placeholder" :style="{ height: `${placeholderHeight}px` }">
              <span class="reveal__line" />
              <span class="reveal__line reveal__line--short" />
            </div>
          </slot>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
/* 外层是网格时取它的间距；包装层也是单列网格，内容可以收缩到容器宽度 */
.reveal {
  gap: inherit;
}

.reveal__layer {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: inherit;
}

.reveal__placeholder {
  display: grid;
  align-content: start;
  gap: var(--nw-sp-2);
  padding-top: var(--nw-sp-1);
  animation: reveal-wait var(--nw-dur-slow) var(--nw-ease-out) 300ms both;
}

.reveal__line {
  width: 55%;
  height: 10px;
  border-radius: 5px;
  background: var(--nw-bg-strong);
}

.reveal__line--short {
  width: 32%;
}

@keyframes reveal-wait {
  from {
    opacity: 0;
  }
}
</style>
