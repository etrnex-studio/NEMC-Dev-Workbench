<script setup lang="ts">
/** 空状态：像素插画只出现在这里与 logo（docs/ui/design-system.md §4）。 */
defineProps<{
  title: string
  description?: string
  items?: string[]
}>()
</script>

<template>
  <div class="empty">
    <svg class="empty__art" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2" y="5" width="12" height="9" class="fill-strong" />
      <rect x="2" y="5" width="12" height="2" class="fill-border" />
      <rect x="6" y="2" width="4" height="3" class="fill-primary" />
      <rect x="4" y="9" width="2" height="2" class="fill-muted" />
      <rect x="10" y="9" width="2" height="2" class="fill-muted" />
      <rect x="6" y="12" width="4" height="1" class="fill-muted" />
    </svg>
    <div class="empty__title">{{ title }}</div>
    <div v-if="description">{{ description }}</div>
    <ul v-if="items?.length" class="empty__items">
      <li v-for="item in items" :key="item">{{ item }}</li>
    </ul>
    <slot name="action" />
  </div>
</template>

<style scoped>
.empty {
  display: grid;
  justify-items: center;
  gap: var(--nw-sp-2);
  padding: 48px var(--nw-sp-4) 56px;
  text-align: center;
  color: var(--nw-text-2);
}

.empty__art {
  width: 64px;
  height: 64px;
  shape-rendering: crispEdges;
}

.fill-strong {
  fill: var(--nw-bg-strong);
}

.fill-border {
  fill: var(--nw-border-strong);
}

.fill-primary {
  fill: var(--nw-primary);
}

.fill-muted {
  fill: var(--nw-text-3);
}

.empty__title {
  font-size: var(--nw-fs-md);
  font-weight: 600;
  color: var(--nw-text);
}

.empty__items {
  display: grid;
  gap: var(--nw-sp-1);
  margin: var(--nw-sp-1) 0 var(--nw-sp-2);
  padding: 0;
  list-style: none;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}
</style>
