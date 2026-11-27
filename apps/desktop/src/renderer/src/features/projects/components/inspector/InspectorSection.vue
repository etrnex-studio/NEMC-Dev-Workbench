<script setup lang="ts">
/** 右侧面板中的一节：小标题（图标、文字、可选的数量与右侧链接）与内容，节与节之间以细线分隔。 */
defineProps<{ title: string; count?: number }>()
</script>

<template>
  <section class="section">
    <div class="section__title">
      <slot name="icon" />
      <span>{{ title }}</span>
      <span v-if="count !== undefined" class="section__count">{{ count }}</span>
      <span class="section__extra"><slot name="extra" /></span>
    </div>
    <slot />
  </section>
</template>

<style scoped>
.section {
  display: grid;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-4);
  border-bottom: 1px solid var(--nw-border);
}

.section__title {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
  font-weight: 600;
}

.section__count {
  min-width: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--nw-bg-strong);
  color: var(--nw-text-2);
  font-size: 12px;
  font-weight: 400;
  text-align: center;
}

.section__extra {
  margin-left: auto;
  font-weight: 400;
}
</style>
