<script setup lang="ts">
/** 表单分区卡片：标题、序号与可选说明；有校验问题时标题旁显示提示点。 */
defineProps<{
  title: string
  index: number
  invalid?: boolean
  hint?: string
}>()
defineSlots<{ default(): unknown; extra?(): unknown }>()
</script>

<template>
  <section class="card nw-rise" :style="{ '--i': index }">
    <header class="card__head">
      <span class="card__index">{{ index + 1 }}</span>
      <h2 class="card__title">{{ title }}</h2>
      <Transition name="nw-fade">
        <span v-if="invalid" class="card__dot" />
      </Transition>
      <span v-if="hint" class="card__hint">{{ hint }}</span>
      <div v-if="$slots.extra" class="card__extra"><slot name="extra" /></div>
    </header>
    <div class="card__body"><slot /></div>
  </section>
</template>

<style scoped>
.card {
  scroll-margin-top: var(--nw-sp-4);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
  transition: border-color var(--nw-dur) var(--nw-ease);
}

.card:focus-within {
  border-color: var(--nw-border-strong);
}

.card__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-3) var(--nw-sp-4);
  border-bottom: 1px solid var(--nw-border);
}

.card__index {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--nw-bg-strong);
  color: var(--nw-text-2);
  font-size: var(--nw-fs-xs);
  font-variant-numeric: tabular-nums;
}

.card__title {
  margin: 0;
  font-size: var(--nw-fs-md);
  font-weight: 600;
}

.card__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--nw-error);
}

.card__hint {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.card__extra {
  margin-left: auto;
  display: flex;
  gap: var(--nw-sp-2);
}

.card__body {
  padding: var(--nw-sp-4);
}

/* 各板块的内容统一宽度并居中，宽屏下不会有的靠左、有的铺满 */
.card__body > :deep(*) {
  width: 100%;
  max-width: var(--editor-content-w, 860px);
  margin-inline: auto;
}
</style>
