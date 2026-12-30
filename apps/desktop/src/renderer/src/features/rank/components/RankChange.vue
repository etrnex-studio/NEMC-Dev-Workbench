<script setup lang="ts">
/** 名次变化：上升（红）、下降（绿）或持平；n 为 null 时只显示图标。 */
import { ArrowDown, ArrowUp, Minus } from 'lucide-vue-next'

defineProps<{ trend: 'up' | 'down' | 'same'; n: number | null }>()
</script>

<template>
  <span class="change" :class="`is-${trend}`">
    <ArrowUp v-if="trend === 'up'" :size="13" />
    <ArrowDown v-else-if="trend === 'down'" :size="13" />
    <Minus v-else :size="13" />
    <span v-if="trend !== 'same' && n !== null">{{ n }}</span>
  </span>
</template>

<style scoped>
.change {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.change.is-up {
  color: var(--nw-error);
}

.change.is-down {
  color: var(--nw-success);
}
</style>
