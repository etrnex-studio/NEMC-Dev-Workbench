<script setup lang="ts">
/** 本页小节：正文右下角的浮动按钮，展开后列出二、三级标题，点击跳到对应位置。 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NPopover, NScrollbar } from 'naive-ui'
import { ListTree } from 'lucide-vue-next'
import type { DocHeading } from '../markdown/render'

defineProps<{ headings: readonly DocHeading[]; active: string | null }>()
const emit = defineEmits<{ jump: [id: string] }>()
const { t } = useI18n()
const open = ref(false)

function jump(id: string): void {
  open.value = false
  emit('jump', id)
}
</script>

<template>
  <NPopover
    v-if="headings.length"
    v-model:show="open"
    trigger="click"
    placement="left-end"
    :show-arrow="false"
  >
    <template #trigger>
      <NButton class="toc-button" circle size="large" :aria-label="t('devdocs.toc')">
        <template #icon><ListTree :size="18" /></template>
      </NButton>
    </template>
    <div class="toc">
      <div class="toc__title">{{ t('devdocs.toc') }}</div>
      <NScrollbar class="toc__list">
        <button
          v-for="heading in headings"
          :key="heading.id"
          type="button"
          class="toc__item"
          :class="{ 'is-sub': heading.level === 3, 'is-active': heading.id === active }"
          @click="jump(heading.id)"
        >
          {{ heading.title }}
        </button>
      </NScrollbar>
    </div>
  </NPopover>
</template>

<style scoped>
.toc-button {
  position: absolute;
  right: var(--nw-sp-6);
  bottom: var(--nw-sp-6);
  background: var(--nw-bg-overlay);
  border: 1px solid var(--nw-border-strong);
  box-shadow: 0 4px 14px var(--nw-shadow);
}

.toc {
  display: grid;
  gap: var(--nw-sp-2);
  width: 280px;
}

.toc__title {
  font-weight: 600;
}

.toc__list {
  max-height: 60vh;
}

.toc__item {
  display: block;
  width: 100%;
  padding: 4px var(--nw-sp-2);
  border: none;
  border-radius: var(--nw-radius-sm);
  background: none;
  color: var(--nw-text-2);
  font: inherit;
  font-size: var(--nw-fs-sm);
  text-align: left;
  cursor: pointer;
}

.toc__item.is-sub {
  padding-left: var(--nw-sp-5);
  font-size: var(--nw-fs-xs);
}

.toc__item:hover {
  background: var(--nw-bg-raised);
  color: var(--nw-text);
}

.toc__item.is-active {
  color: var(--nw-primary);
}
</style>
