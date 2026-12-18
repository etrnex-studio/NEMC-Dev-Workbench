<script setup lang="ts">
/** 更新日志的 Markdown 正文展示；点击 https 链接经系统浏览器打开。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { appApi } from './app-api'
import { renderChangelogMarkdown } from './changelog-markdown'

const props = defineProps<{ notes?: string }>()
const { t } = useI18n()
const html = computed(() => (props.notes ? renderChangelogMarkdown(props.notes) : ''))

function onClick(event: MouseEvent): void {
  const link = (event.target as HTMLElement | null)?.closest('a')
  const href = link?.getAttribute('href')
  if (!href) return
  event.preventDefault()
  void appApi.openExternal(href)
}
</script>

<template>
  <div class="notes-box">
    <div class="notes-box__label">{{ t('settings.updates.changelog.notesHeading') }}</div>
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div v-if="html" class="notes nw-selectable" @click="onClick" v-html="html" />
    <p v-else class="notes-empty">{{ t('settings.updates.changelog.emptyNotes') }}</p>
  </div>
</template>

<style scoped>
.notes-box {
  display: grid;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-3) var(--nw-sp-4);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.notes-box__label {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  font-weight: 600;
  letter-spacing: 0.02em;
}

.notes {
  max-height: 44vh;
  overflow-y: auto;
  padding-right: var(--nw-sp-1);
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
  line-height: 1.65;
  word-break: break-word;
}

.notes :deep(h1),
.notes :deep(h2),
.notes :deep(h3),
.notes :deep(h4) {
  margin: var(--nw-sp-3) 0 var(--nw-sp-2);
  color: var(--nw-text);
  font-weight: 600;
  line-height: 1.35;
}

.notes :deep(h1) {
  font-size: var(--nw-fs-md);
}

.notes :deep(h2) {
  padding-bottom: 4px;
  border-bottom: 1px solid var(--nw-border);
  font-size: var(--nw-fs);
}

.notes :deep(h3),
.notes :deep(h4) {
  font-size: var(--nw-fs-sm);
}

.notes :deep(> :first-child) {
  margin-top: 0;
}

.notes :deep(> :last-child) {
  margin-bottom: 0;
}

.notes :deep(p),
.notes :deep(ul),
.notes :deep(ol) {
  margin: 0 0 var(--nw-sp-2);
}

.notes :deep(ul),
.notes :deep(ol) {
  padding-left: 1.4em;
}

.notes :deep(li) {
  margin: 3px 0;
}

.notes :deep(code) {
  padding: 1px 5px;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-raised);
  color: var(--nw-text);
  font-family: var(--nw-mono);
  font-size: 0.92em;
}

.notes :deep(pre) {
  margin: 0 0 var(--nw-sp-2);
  padding: var(--nw-sp-2) var(--nw-sp-3);
  overflow-x: auto;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-base);
}

.notes :deep(pre code) {
  padding: 0;
  background: transparent;
}

.notes :deep(blockquote) {
  margin: 0 0 var(--nw-sp-2);
  padding: 2px 0 2px var(--nw-sp-3);
  border-left: 3px solid var(--nw-border-strong);
  color: var(--nw-text-3);
}

.notes :deep(a) {
  color: var(--nw-link);
  text-decoration: none;
}

.notes :deep(a:hover) {
  text-decoration: underline;
}

.notes :deep(a:focus:not(:focus-visible)) {
  outline: none;
}

.notes :deep(hr) {
  margin: var(--nw-sp-3) 0;
  border: 0;
  border-top: 1px solid var(--nw-border);
}

.notes :deep(.cl-table) {
  overflow-x: auto;
  margin-bottom: var(--nw-sp-2);
}

.notes :deep(table) {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--nw-fs-xs);
}

.notes :deep(th),
.notes :deep(td) {
  padding: 6px 8px;
  border: 1px solid var(--nw-border);
  text-align: left;
}

.notes :deep(th) {
  background: var(--nw-bg-raised);
  color: var(--nw-text);
}

.notes-empty {
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}
</style>
