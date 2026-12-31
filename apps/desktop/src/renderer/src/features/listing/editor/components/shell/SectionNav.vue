<script setup lang="ts">
/** 左侧分区导航：点击滚动到分区，当前分区高亮，有校验问题的分区显示提示点；footer 插槽贴在底部。 */
import type { SectionId } from '../../../../../../../shared/editor'

defineProps<{
  sections: readonly { id: SectionId; title: string }[]
  active: SectionId | null
  invalid: ReadonlySet<SectionId>
}>()
const emit = defineEmits<{ select: [id: SectionId] }>()
</script>

<template>
  <aside class="side">
    <nav class="nav">
      <button
        v-for="(s, i) in sections"
        :key="s.id"
        type="button"
        class="nav__item nw-rise"
        :class="{ 'is-active': s.id === active }"
        :style="{ '--i': i }"
        @click="emit('select', s.id)"
      >
        <span class="nav__bar" />
        <span class="nav__text">{{ s.title }}</span>
        <Transition name="nw-fade">
          <span v-if="invalid.has(s.id)" class="nav__dot" />
        </Transition>
      </button>
    </nav>
    <slot name="footer" />
  </aside>
</template>

<style scoped>
.side {
  display: flex;
  flex-direction: column;
  gap: var(--nw-sp-4);
  height: 100%;
  min-height: 0;
}

.nav {
  display: grid;
  align-content: start;
  gap: 2px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.nav__item {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  padding: 7px var(--nw-sp-3);
  border: 0;
  border-radius: var(--nw-radius-md);
  background: transparent;
  color: var(--nw-text-2);
  font: inherit;
  font-size: var(--nw-fs-sm);
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--nw-dur) var(--nw-ease),
    color var(--nw-dur) var(--nw-ease);
}

.nav__item:hover {
  background: var(--nw-bg-raised);
  color: var(--nw-text);
}

.nav__item.is-active {
  background: var(--nw-bg-raised);
  color: var(--nw-text);
}

.nav__bar {
  position: absolute;
  left: 0;
  top: 8px;
  bottom: 8px;
  width: 3px;
  border-radius: 2px;
  background: var(--nw-primary);
  transform: scaleY(0);
  transition: transform var(--nw-dur) var(--nw-ease-out);
}

.nav__item.is-active .nav__bar {
  transform: scaleY(1);
}

.nav__text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--nw-error);
}
</style>
