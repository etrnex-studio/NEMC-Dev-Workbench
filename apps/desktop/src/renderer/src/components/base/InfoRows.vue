<script setup lang="ts">
/** 键值行的容器：标签一列、值一列，各行对齐。行用 InfoRow。 */
</script>

<template>
  <div class="info-rows"><slot /></div>
</template>

<style scoped>
.info-rows {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: var(--nw-sp-4);
  row-gap: var(--nw-sp-2);
  align-items: center;
  font-size: var(--nw-fs-sm);
}
</style>
