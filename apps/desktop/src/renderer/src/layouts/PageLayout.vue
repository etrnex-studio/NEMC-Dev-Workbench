<script setup lang="ts">
/**
 * 页面容器：主区独立滚动；aside 插槽为右侧检查器（滑入滑出，收起后才收回位置）；wide 时不限最大宽度。
 * fill 时内容区占满可视高度、主区不滚动，由页面自己决定哪一块滚动（例如编辑页只滚动表单）。
 */
import { ref } from 'vue'

defineProps<{ fill?: boolean; wide?: boolean }>()
/** 检查器离场期间仍保留它的列。 */
const leaving = ref(false)
</script>

<template>
  <div
    class="page-layout"
    :class="{ 'has-aside': $slots.aside || leaving, 'is-fill': fill, 'is-wide': wide }"
  >
    <section class="page-layout__main">
      <div class="page-layout__inner"><slot /></div>
    </section>
    <Transition name="nw-side" @before-leave="leaving = true" @after-leave="leaving = false">
      <aside v-if="$slots.aside" class="page-layout__aside"><slot name="aside" /></aside>
    </Transition>
  </div>
</template>

<style scoped>
.page-layout {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

.page-layout.has-aside {
  grid-template-columns: minmax(0, 1fr) var(--nw-inspector-w);
}

.page-layout__main {
  min-height: 0;
  overflow-y: auto;
  padding: var(--nw-sp-5) var(--nw-sp-6) 96px;
}

.page-layout__inner {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-4);
  max-width: 1360px;
  margin: 0 auto;
}

.page-layout.is-fill .page-layout__main {
  overflow: hidden;
  padding-bottom: var(--nw-sp-5);
}

.page-layout.is-wide .page-layout__inner {
  max-width: none;
}

.page-layout.is-fill .page-layout__inner {
  height: 100%;
  grid-template-rows: minmax(0, 1fr);
}

/* 页面根节点多为单列网格：它的子项允许收缩到容器宽度，宽表格在自身内部滚动，不撑宽整页 */
.page-layout__inner > :deep(* > *) {
  min-width: 0;
}

.page-layout__aside {
  min-height: 0;
  overflow-y: auto;
  background: var(--nw-bg-base);
  border-left: 1px solid var(--nw-border);
}
</style>
