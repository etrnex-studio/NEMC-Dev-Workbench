<script setup lang="ts">
/** 页面头部：统一左对齐面包屑、标题（可带帮助问号）、元信息与操作区。文本由调用方翻译后传入。 */
import HelpTip from './HelpTip.vue'

defineProps<{
  title: string
  crumbs?: string[]
  help?: string
}>()
</script>

<template>
  <header class="page-header">
    <div class="page-header__main">
      <nav v-if="crumbs?.length" class="page-header__crumbs">
        <span v-for="crumb in crumbs" :key="crumb">{{ crumb }}</span>
      </nav>
      <div class="page-header__title-row">
        <h1 class="page-header__title">{{ title }}</h1>
        <HelpTip v-if="help" :text="help" />
      </div>
      <div v-if="$slots.meta" class="page-header__meta"><slot name="meta" /></div>
    </div>
    <div v-if="$slots.actions" class="page-header__actions"><slot name="actions" /></div>
  </header>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--nw-sp-4);
  flex-wrap: wrap;
}

.page-header__main {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
}

.page-header__crumbs {
  display: flex;
  gap: var(--nw-sp-1);
  font-size: var(--nw-fs-xs);
  line-height: 18px;
  color: var(--nw-text-3);
}

.page-header__crumbs span + span::before {
  content: '/';
  margin-right: var(--nw-sp-1);
}

.page-header__title-row {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  max-width: 100%;
  min-width: 0;
}

.page-header__title {
  margin: 2px 0 0;
  font-size: var(--nw-fs-xl);
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: -0.02em;
}

.page-header__meta {
  display: flex;
  gap: var(--nw-sp-3);
  flex-wrap: wrap;
  margin-top: 2px;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.page-header__actions {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}
</style>
