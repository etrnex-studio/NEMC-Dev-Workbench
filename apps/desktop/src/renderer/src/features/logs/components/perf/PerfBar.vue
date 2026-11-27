<script setup lang="ts">
/** 表格里的耗时单元格：耗时与占比，底下一条按占比填充的横条。 */
import { formatNs, formatPercent } from '../../perf/perf-format'

defineProps<{ ns: number; percent: number }>()
</script>

<template>
  <div class="bar">
    <span class="bar__fill" :style="{ width: `${percent}%` }" />
    <span class="bar__value">{{ formatNs(ns) }}</span>
    <span class="bar__percent">{{ formatPercent(percent) }}</span>
  </div>
</template>

<style scoped>
.bar {
  position: relative;
  display: flex;
  justify-content: space-between;
  gap: var(--nw-sp-2);
  padding: 1px var(--nw-sp-1);
  font-variant-numeric: tabular-nums;
}

.bar__fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-warning-soft);
  pointer-events: none;
}

.bar__value,
.bar__percent {
  position: relative;
}

.bar__percent {
  color: var(--nw-text-3);
}
</style>
