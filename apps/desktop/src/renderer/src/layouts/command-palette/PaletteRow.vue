<script setup lang="ts">
import type { PaletteItem, PaletteSubAction } from './palette-types'

defineProps<{
  item: PaletteItem
  active: boolean
}>()

const emit = defineEmits<{
  hover: []
  select: [item: PaletteItem]
  subAction: [item: PaletteItem, action: PaletteSubAction]
}>()
</script>

<template>
  <div
    class="palette-row"
    :class="{ 'is-active': active }"
    role="option"
    :aria-selected="active"
    @mouseenter="emit('hover')"
    @click="emit('select', item)"
  >
    <span class="palette-row__icon">
      <component :is="item.icon" :size="16" />
    </span>
    <span class="palette-row__body">
      <span class="palette-row__title">{{ item.title }}</span>
      <span v-if="item.subtitle" class="palette-row__sub">{{ item.subtitle }}</span>
    </span>
    <span v-if="item.badge" class="palette-row__badge">{{ item.badge }}</span>
    <div v-if="item.actions?.length" class="palette-row__actions" @click.stop>
      <button
        v-for="action in item.actions"
        :key="action.id"
        type="button"
        class="palette-row__action"
        :title="action.label"
        :aria-label="action.label"
        @click="emit('subAction', item, action)"
      >
        <component :is="action.icon" :size="14" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.palette-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 6px 12px;
  border-radius: var(--nw-radius-md);
  color: var(--nw-text);
  cursor: pointer;
  transition: background-color var(--nw-dur-fast) var(--nw-ease);
}

.palette-row.is-active {
  background: var(--nw-primary-soft);
}

.palette-row.is-active::before {
  content: '';
  position: absolute;
  left: 3px;
  top: 8px;
  bottom: 8px;
  width: 3px;
  border-radius: 2px;
  background: var(--nw-primary);
}

.palette-row__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-raised);
  color: var(--nw-text-2);
}

.palette-row.is-active .palette-row__icon {
  color: var(--nw-primary);
}

.palette-row__body {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.palette-row__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--nw-fs);
  font-weight: 500;
  line-height: 1.3;
}

.palette-row__sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  line-height: 1.25;
}

.palette-row__badge {
  flex: none;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--nw-bg-strong);
  color: var(--nw-text-2);
  font-size: var(--nw-fs-xs);
}

.palette-row__actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  max-width: 0;
  margin-left: -10px;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
  transition:
    opacity var(--nw-dur-fast) var(--nw-ease),
    max-width var(--nw-dur-fast) var(--nw-ease),
    margin-left var(--nw-dur-fast) var(--nw-ease);
}

.palette-row.is-active .palette-row__actions,
.palette-row:hover .palette-row__actions,
.palette-row:focus-within .palette-row__actions {
  max-width: 160px;
  margin-left: 0;
  opacity: 1;
  pointer-events: auto;
}

.palette-row__action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-raised);
  color: var(--nw-text-2);
  cursor: pointer;
  transition:
    color var(--nw-dur-fast) var(--nw-ease),
    border-color var(--nw-dur-fast) var(--nw-ease),
    background-color var(--nw-dur-fast) var(--nw-ease);
}

.palette-row__action:hover {
  border-color: var(--nw-primary);
  background: var(--nw-bg-strong);
  color: var(--nw-text);
}
</style>
