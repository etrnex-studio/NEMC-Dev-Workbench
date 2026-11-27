<script setup lang="ts">
/** 设置项的一行：左侧名称与说明，右侧控件；各行的控件右对齐。 */
defineProps<{ label: string; hint?: string }>()
</script>

<template>
  <div class="row">
    <div class="row__text">
      <span class="row__label">{{ label }}</span>
      <span v-if="hint" class="row__hint">{{ hint }}</span>
    </div>
    <div class="row__control"><slot /></div>
  </div>
</template>

<style scoped>
.row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-2) 0;
  border-bottom: 1px solid var(--nw-border);
}

.row:last-child {
  border-bottom: 0;
}

.row__text {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.row__hint {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.row__control {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
