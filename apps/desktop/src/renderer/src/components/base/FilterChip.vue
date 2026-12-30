<script setup lang="ts">
/** 筛选标签（组件规范 nw-chip）：胶囊形，带计数；选中时为主色浅底与主色描边。 */
defineProps<{ label: string; count?: number; active: boolean }>()
const emit = defineEmits<{ select: [] }>()
</script>

<template>
  <button
    type="button"
    class="chip"
    :class="{ 'is-active': active }"
    :aria-pressed="active"
    @click="emit('select')"
  >
    <span>{{ label }}</span>
    <span v-if="count !== undefined" class="chip__count">{{ count }}</span>
  </button>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: var(--nw-h-sm);
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--nw-radius-md);
  background: transparent;
  color: var(--nw-text-2);
  font: inherit;
  font-size: var(--nw-fs-sm);
  white-space: nowrap;
  cursor: pointer;
  transition:
    color var(--nw-dur-fast) var(--nw-ease),
    border-color var(--nw-dur-fast) var(--nw-ease),
    background-color var(--nw-dur-fast) var(--nw-ease);
}

.chip:hover {
  background: color-mix(in srgb, var(--nw-bg-strong) 48%, transparent);
  color: var(--nw-text);
}

.chip:focus-visible {
  outline: 2px solid var(--nw-primary);
  outline-offset: 1px;
}

.chip.is-active {
  border-color: var(--nw-border-strong);
  background: var(--nw-bg-raised);
  color: var(--nw-text);
  font-weight: 500;
}

.chip__count {
  color: var(--nw-text-3);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  font-variant-numeric: tabular-nums;
}

.chip.is-active .chip__count {
  color: var(--nw-primary-hover);
}
</style>
