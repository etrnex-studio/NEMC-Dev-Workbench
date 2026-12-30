<script setup lang="ts">
/**
 * 文档正文：markdown-it 渲染出的 HTML（不含任何原始 HTML，见 markdown/render.ts），
 * 页头注明来源与“在浏览器中打开”；点击链接交给页面处理。
 */
import { useI18n } from 'vue-i18n'
import { NButton, NTag } from 'naive-ui'
import { ExternalLink, Star } from 'lucide-vue-next'
import type { DocPageView, DocTreeNode } from '../../../../../shared/dto/devdocs'
import StatusDot from '../../../components/base/StatusDot.vue'
import type { RenderedDoc } from '../markdown/render'

defineProps<{
  page: DocPageView
  rendered: RenderedDoc
  updated: boolean
  /** 当前页在目录中的子页；目录页本身没有正文时列出它们。 */
  children: readonly DocTreeNode[]
  favorite: boolean
}>()
const emit = defineEmits<{
  link: [href: string]
  source: [url: string]
  open: [path: string]
  favorite: [on: boolean]
}>()
const { t } = useI18n()

function onClick(event: MouseEvent): void {
  const anchor = (event.target as HTMLElement | null)?.closest('a')
  const href = anchor?.getAttribute('href')
  if (!href) return
  event.preventDefault()
  emit('link', href)
}
</script>

<template>
  <article class="doc">
    <div class="doc__meta">
      <span>{{ t('devdocs.source') }}</span>
      <NTag v-if="page.stale" size="small" type="warning" :bordered="false">
        {{ t('devdocs.stale') }}
      </NTag>
      <span v-if="updated" class="doc__updated">
        <StatusDot tone="success" />
        {{ t('devdocs.updated') }}
      </span>
      <NButton
        text
        size="small"
        class="doc__open"
        :type="favorite ? 'warning' : 'default'"
        @click="emit('favorite', !favorite)"
      >
        <template #icon><Star :size="14" :fill="favorite ? 'currentColor' : 'none'" /></template>
        {{ t(favorite ? 'devdocs.favorites.remove' : 'devdocs.favorites.add') }}
      </NButton>
      <NButton text size="small" @click="emit('source', page.sourceUrl)">
        <template #icon><ExternalLink :size="14" /></template>
        {{ t('devdocs.openInBrowser') }}
      </NButton>
    </div>
    <div v-if="!page.markdown.trim()" class="doc__body nw-selectable">
      <h1>{{ page.title }}</h1>
      <p v-if="!children.length" class="doc__empty">{{ t('devdocs.emptyPage') }}</p>
      <ul v-else>
        <li v-for="child in children" :key="child.title">
          <a v-if="child.path" href="#" @click.prevent="emit('open', child.path)">{{
            child.title
          }}</a>
          <span v-else>{{ child.title }}</span>
        </li>
      </ul>
    </div>
    <!-- 内容由 markdown-it 以 html: false 生成，原始 HTML 已被转义 -->
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div v-else class="doc__body nw-selectable" @click="onClick" v-html="rendered.html" />
  </article>
</template>

<style scoped>
.doc {
  display: grid;
  gap: var(--nw-sp-3);
  width: 100%;
  max-width: 920px;
  margin: 0 auto;
  padding: var(--nw-sp-4) var(--nw-sp-6) 96px;
}

.doc__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.doc__updated {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--nw-text-2);
}

.doc__open {
  margin-left: auto;
}

.doc__empty {
  color: var(--nw-text-3);
  text-align: center;
}

.doc__body {
  min-width: 0;
  font-size: var(--nw-fs);
  line-height: 1.75;
  color: var(--nw-text);
  overflow-wrap: anywhere;
}

.doc__body :deep(h1) {
  margin: var(--nw-sp-3) 0 var(--nw-sp-5);
  padding-bottom: var(--nw-sp-4);
  border-bottom: 1px solid var(--nw-border);
  font-size: 26px;
  text-align: left;
}

.doc__body :deep(h2) {
  margin: var(--nw-sp-6) 0 var(--nw-sp-3);
  padding-bottom: var(--nw-sp-2);
  border-bottom: 1px solid var(--nw-border);
  font-size: 20px;
}

.doc__body :deep(h3) {
  margin: var(--nw-sp-5) 0 var(--nw-sp-2);
  font-size: 17px;
}

.doc__body :deep(h4) {
  margin: var(--nw-sp-4) 0 var(--nw-sp-2);
  font-size: var(--nw-fs-md);
}

.doc__body :deep(:is(h1, h2, h3, h4)) {
  scroll-margin-top: var(--nw-sp-4);
}

.doc__body :deep(p) {
  margin: var(--nw-sp-2) 0;
}

.doc__body :deep(ul),
.doc__body :deep(ol) {
  padding-left: 1.6em;
}

.doc__body :deep(a) {
  color: var(--nw-link);
  text-decoration: none;
}

.doc__body :deep(a:hover) {
  text-decoration: underline;
}

.doc__body :deep(img) {
  max-width: 100%;
  border-radius: var(--nw-radius-sm);
}

.doc__body :deep(blockquote) {
  margin: var(--nw-sp-3) 0;
  padding: var(--nw-sp-2) var(--nw-sp-4);
  border-left: 3px solid var(--nw-primary);
  border-radius: 0 var(--nw-radius-sm) var(--nw-radius-sm) 0;
  background: var(--nw-bg-raised);
  color: var(--nw-text-2);
}

.doc__body :deep(code) {
  padding: 1px 5px;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-strong);
  font-family: var(--nw-mono);
  font-size: 0.9em;
}

.doc__body :deep(.doc-code) {
  margin: var(--nw-sp-3) 0;
  padding: var(--nw-sp-3) var(--nw-sp-4);
  overflow-x: auto;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-base);
  line-height: 1.6;
}

.doc__body :deep(pre code) {
  padding: 0;
  background: none;
  font-size: var(--nw-fs-sm);
}

.doc__body :deep(.doc-table) {
  margin: var(--nw-sp-3) 0;
  overflow-x: auto;
}

.doc__body :deep(table) {
  border-collapse: collapse;
  min-width: 50%;
  font-size: var(--nw-fs-sm);
}

.doc__body :deep(th),
.doc__body :deep(td) {
  padding: 6px var(--nw-sp-3);
  border: 1px solid var(--nw-border-strong);
  text-align: left;
  vertical-align: top;
}

.doc__body :deep(th) {
  background: var(--nw-bg-raised);
  font-weight: 600;
}

.doc__body :deep(.doc-label) {
  display: inline-block;
  margin-right: 4px;
  padding: 0 6px;
  border-radius: var(--nw-radius-sm);
  font-size: var(--nw-fs-xs);
  font-weight: 600;
  line-height: 20px;
}

.doc__body :deep(.doc-label.is-server) {
  color: var(--nw-doc-server);
  background: color-mix(in srgb, var(--nw-doc-server) 16%, transparent);
}

.doc__body :deep(.doc-label.is-client) {
  color: var(--nw-doc-client);
  background: color-mix(in srgb, var(--nw-doc-client) 16%, transparent);
}

.doc__body :deep(.hljs-keyword),
.doc__body :deep(.hljs-selector-tag) {
  color: var(--nw-code-keyword);
}

.doc__body :deep(.hljs-string),
.doc__body :deep(.hljs-attr) {
  color: var(--nw-code-string);
}

.doc__body :deep(.hljs-number),
.doc__body :deep(.hljs-literal) {
  color: var(--nw-code-number);
}

.doc__body :deep(.hljs-comment) {
  color: var(--nw-code-comment);
  font-style: italic;
}

.doc__body :deep(.hljs-title),
.doc__body :deep(.hljs-function) {
  color: var(--nw-code-title);
}

.doc__body :deep(.hljs-built_in),
.doc__body :deep(.hljs-type) {
  color: var(--nw-code-built-in);
}

.doc__body :deep(.hljs-meta),
.doc__body :deep(.hljs-params) {
  color: var(--nw-code-meta);
}
</style>
