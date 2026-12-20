<script setup lang="ts">
/** Agent 回复 Markdown 正文渲染：安全输出 HTML，拦截 file:///、UI 节点路径、外链与代码复制交互。 */
import { computed } from 'vue'
import { useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { renderAgentMarkdown } from './agent-markdown'

const props = defineProps<{ readonly source: string }>()
const emit = defineEmits<{
  openFile: [filePath: string, line?: number]
  selectNode: [nodePath: string]
  openExternal: [url: string]
}>()

const { t } = useI18n()
const message = useMessage()
const html = computed(() =>
  renderAgentMarkdown(props.source, { copyLabel: t('studioEditor.agentChat.copyCode') })
)

async function copyCodeBlock(btn: HTMLElement): Promise<void> {
  const code = btn.closest('.amd-code')?.querySelector('code')?.textContent ?? ''
  if (!code) return
  await navigator.clipboard.writeText(code).catch(() => undefined)
  message.success(t('studioEditor.agentChat.copied'))
}

function handleLinkOrChip(target: HTMLElement): boolean {
  const fileEl = target.closest<HTMLElement>('[data-file-path]')
  if (fileEl?.dataset['filePath']) {
    const line = fileEl.dataset['fileLine'] ? Number(fileEl.dataset['fileLine']) : undefined
    emit('openFile', fileEl.dataset['filePath'], line)
    return true
  }
  const nodeEl = target.closest<HTMLElement>('[data-node-path]')
  if (nodeEl?.dataset['nodePath']) {
    emit('selectNode', nodeEl.dataset['nodePath'])
    return true
  }
  const extEl = target.closest<HTMLElement>('[data-ext-url]')
  if (extEl?.dataset['extUrl']) {
    emit('openExternal', extEl.dataset['extUrl'])
    return true
  }
  return false
}

async function onClick(e: MouseEvent): Promise<void> {
  const target = e.target as HTMLElement | null
  if (!target) return
  const copyBtn = target.closest<HTMLElement>('[data-copy-code]')
  if (copyBtn) {
    e.preventDefault()
    await copyCodeBlock(copyBtn)
    return
  }
  if (handleLinkOrChip(target)) e.preventDefault()
}
</script>

<template>
  <!-- 内容由 markdown-it（html: false）生成，原始 HTML 已全部转义，javascript:/data: 链接已剥离 -->
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div class="amd-body nw-selectable" @click="onClick" v-html="html" />
</template>

<style scoped>
.amd-body {
  min-width: 0;
  max-width: 100%;
  font-size: var(--nw-fs-sm);
  line-height: 1.62;
  color: var(--nw-text);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.amd-body :deep(> *:first-child) {
  margin-top: 0;
}

.amd-body :deep(> *:last-child) {
  margin-bottom: 0;
}

.amd-body :deep(p),
.amd-body :deep(ul),
.amd-body :deep(ol),
.amd-body :deep(blockquote) {
  margin: 0 0 8px;
}

.amd-body :deep(ul),
.amd-body :deep(ol) {
  padding-left: 18px;
}

.amd-body :deep(li) {
  margin: 2px 0;
}

.amd-body :deep(h1),
.amd-body :deep(h2),
.amd-body :deep(h3),
.amd-body :deep(h4) {
  margin: 10px 0 6px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--nw-text);
}

.amd-body :deep(h1) {
  font-size: var(--nw-fs-md);
}

.amd-body :deep(h2),
.amd-body :deep(h3),
.amd-body :deep(h4) {
  font-size: var(--nw-fs);
}

.amd-body :deep(blockquote) {
  padding: 4px 10px;
  border-left: 2px solid var(--nw-primary);
  color: var(--nw-text-2);
  background: color-mix(in srgb, var(--nw-bg-raised) 50%, transparent);
  border-radius: 0 var(--nw-radius-sm) var(--nw-radius-sm) 0;
}

.amd-body :deep(.amd-link) {
  color: var(--nw-link);
  text-decoration: none;
  border-bottom: 1px dashed color-mix(in srgb, var(--nw-link) 55%, transparent);
  cursor: pointer;
}

.amd-body :deep(.amd-link:hover) {
  border-bottom-style: solid;
}

.amd-body :deep(.amd-link--file) {
  font-family: var(--nw-mono);
  font-size: 12px;
}

.amd-body :deep(.amd-inline-code) {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--nw-bg-raised);
  border: 1px solid var(--nw-border);
  font-family: var(--nw-mono);
  font-size: 12px;
  color: var(--nw-text);
}

.amd-body :deep(.amd-chip) {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 0 6px;
  margin: 0 1px;
  border-radius: 4px;
  border: 1px solid color-mix(in srgb, var(--nw-primary) 42%, var(--nw-border));
  background: color-mix(in srgb, var(--nw-primary) 14%, var(--nw-bg-base));
  color: var(--nw-primary-hover);
  font-family: var(--nw-mono);
  font-size: 12px;
  line-height: 1.5;
  cursor: pointer;
  vertical-align: baseline;
  overflow-wrap: anywhere;
  text-align: left;
}

.amd-body :deep(.amd-chip:hover) {
  background: color-mix(in srgb, var(--nw-primary) 24%, var(--nw-bg-base));
}

.amd-body :deep(.amd-chip--file) {
  border-color: color-mix(in srgb, var(--nw-info) 42%, var(--nw-border));
  background: color-mix(in srgb, var(--nw-info) 12%, var(--nw-bg-base));
  color: var(--nw-link);
}

.amd-body :deep(.amd-code) {
  margin: 6px 0;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-base);
  overflow: hidden;
  max-width: 100%;
}

.amd-body :deep(.amd-code__head) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px;
  border-bottom: 1px solid var(--nw-border);
  background: var(--nw-bg-panel);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  user-select: none;
}

.amd-body :deep(.amd-code__copy) {
  border: none;
  background: transparent;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-xs);
  cursor: pointer;
  padding: 0 4px;
}

.amd-body :deep(.amd-code__copy:hover) {
  color: var(--nw-text);
}

.amd-body :deep(.amd-code__pre) {
  margin: 0;
  padding: 8px 10px;
  max-height: 260px;
  overflow: auto;
  font-family: var(--nw-mono);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre;
}

.amd-body :deep(.amd-table-wrap) {
  margin: 8px 0;
  max-width: 100%;
  overflow-x: auto;
  border: 1px solid color-mix(in srgb, var(--nw-text) 24%, var(--nw-border-strong));
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-base);
}

.amd-body :deep(table) {
  border-collapse: collapse;
  font-size: var(--nw-fs-xs);
  line-height: 1.5;
  width: max-content;
  min-width: 100%;
  overflow-wrap: break-word;
  word-break: normal;
}

.amd-body :deep(th),
.amd-body :deep(td) {
  padding: 6px 10px;
  border-right: 1px solid color-mix(in srgb, var(--nw-text) 20%, var(--nw-border-strong));
  border-bottom: 1px solid color-mix(in srgb, var(--nw-text) 20%, var(--nw-border-strong));
  text-align: left;
  vertical-align: top;
  min-width: 96px;
  max-width: 210px;
  overflow-wrap: break-word;
  word-break: normal;
}

.amd-body :deep(th:last-child),
.amd-body :deep(td:last-child) {
  border-right: none;
}

.amd-body :deep(tbody tr:last-child td) {
  border-bottom: none;
}

.amd-body :deep(thead th) {
  background: var(--nw-bg-panel);
  border-bottom: 1.5px solid color-mix(in srgb, var(--nw-text) 28%, var(--nw-border-strong));
  font-weight: 600;
  color: var(--nw-text);
  white-space: nowrap;
}

.amd-body :deep(tbody tr:nth-child(even)) {
  background: color-mix(in srgb, var(--nw-bg-raised) 45%, transparent);
}

.amd-body :deep(td .amd-inline-code) {
  overflow-wrap: break-word;
  word-break: normal;
}

.amd-body :deep(.hljs-keyword),
.amd-body :deep(.hljs-selector-tag) {
  color: var(--nw-code-keyword);
}

.amd-body :deep(.hljs-string),
.amd-body :deep(.hljs-attr) {
  color: var(--nw-code-string);
}

.amd-body :deep(.hljs-number),
.amd-body :deep(.hljs-literal) {
  color: var(--nw-code-number);
}

.amd-body :deep(.hljs-comment) {
  color: var(--nw-code-comment);
  font-style: italic;
}

.amd-body :deep(.hljs-title),
.amd-body :deep(.hljs-function) {
  color: var(--nw-code-title);
}

.amd-body :deep(.hljs-built_in),
.amd-body :deep(.hljs-type) {
  color: var(--nw-code-built-in);
}

.amd-body :deep(.hljs-meta),
.amd-body :deep(.hljs-params) {
  color: var(--nw-code-meta);
}
</style>
