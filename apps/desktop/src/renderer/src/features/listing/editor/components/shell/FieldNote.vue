<script setup lang="ts">
/** 字段下方的说明：运营配置的说明文字、规则提示或红字警示；多行文字保留换行。 */
withDefaults(defineProps<{ text: string; tone?: 'muted' | 'error' | 'warning' }>(), {
  tone: 'muted'
})
</script>

<template>
  <p v-if="text" class="note" :class="`is-${tone}`">{{ text }}</p>
</template>

<style scoped>
.note {
  margin: var(--nw-sp-1) 0 0;
  font-size: var(--nw-fs-xs);
  line-height: 1.6;
  white-space: pre-line;
  color: var(--nw-text-3);
}

.note.is-error {
  color: var(--nw-error);
}

.note.is-warning {
  color: var(--nw-warning);
}
</style>
