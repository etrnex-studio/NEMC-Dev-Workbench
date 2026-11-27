<script setup lang="ts">
/** 前置关系标记，颜色与工具栏图例一致。 */
import { Link2 } from 'lucide-vue-next'

defineProps<{ label: string; muted?: boolean }>()
</script>

<template>
  <span class="rel" :class="{ 'is-muted': muted }">
    <Link2 :size="12" />
    <span class="rel__label">{{ label }}</span>
  </span>
</template>

<style scoped>
.rel {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 6px;
  border-radius: var(--nw-radius-sm);
  font-size: 12px;
  background: color-mix(in srgb, var(--nw-rel-depends) 16%, transparent);
  color: var(--nw-rel-depends);
  white-space: nowrap;
}

.rel__label {
  overflow: hidden;
  text-overflow: ellipsis;
}

.rel.is-muted {
  opacity: 0.7;
}
</style>
