<script setup lang="ts">
/**
 * 全文搜索结果：每页一行标题与命中次数、目录位置与最多三条片段（关键词与页内查找同色）；
 * 点击片段打开该页并定位到这一处，点击标题定位到第一处。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { ExternalLink, X } from 'lucide-vue-next'
import type {
  DocTextHit,
  DocTextResult,
  DocTextSearchView
} from '../../../../../shared/dto/devdocs'
import EmptyState from '../../../components/base/EmptyState.vue'
import HelpTip from '../../../components/base/HelpTip.vue'
import LoadingSkeleton from '../../../components/base/LoadingSkeleton.vue'

const props = defineProps<{
  keyword: string
  sectionLabel: string
  view: DocTextSearchView | null
  loading: boolean
  error: string | null
}>()
const emit = defineEmits<{
  open: [result: DocTextResult, hit: DocTextHit | undefined]
  source: [url: string]
  retry: []
  close: []
}>()
const { t } = useI18n()

const summary = computed(() =>
  props.view
    ? t('devdocs.fullText.summary', { section: props.sectionLabel, count: props.view.total })
    : props.sectionLabel
)

/** 片段按关键词的位置切开，命中的部分加底色。 */
function pieces(hit: DocTextHit): { text: string; mark: boolean }[] {
  const out: { text: string; mark: boolean }[] = []
  let at = 0
  for (const [start, end] of hit.marks) {
    if (start > at) out.push({ text: hit.snippet.slice(at, start), mark: false })
    out.push({ text: hit.snippet.slice(start, end), mark: true })
    at = end
  }
  if (at < hit.snippet.length) out.push({ text: hit.snippet.slice(at), mark: false })
  return out
}
</script>

<template>
  <section class="results">
    <header class="results__head">
      <span class="results__title">{{ t('devdocs.fullText.title', { keyword }) }}</span>
      <HelpTip :text="t('devdocs.fullText.help')" />
      <span class="results__meta">{{ summary }}</span>
      <NButton
        v-if="view"
        text
        size="small"
        class="results__source"
        @click="emit('source', view.sourceUrl)"
      >
        <template #icon><ExternalLink :size="14" /></template>
        {{ t('devdocs.fullText.official') }}
      </NButton>
      <NButton
        quaternary
        circle
        size="small"
        :class="{ results__source: !view }"
        :aria-label="t('devdocs.fullText.close')"
        @click="emit('close')"
      >
        <template #icon><X :size="15" /></template>
      </NButton>
    </header>
    <div v-if="loading" class="results__loading">
      <LoadingSkeleton :count="4" :height="84" />
    </div>
    <EmptyState v-else-if="error" :title="t('devdocs.fullText.failed')" :description="error">
      <template #action>
        <NButton size="small" @click="emit('retry')">{{ t('devdocs.retry') }}</NButton>
      </template>
    </EmptyState>
    <EmptyState
      v-else-if="view && !view.results.length"
      :title="t('devdocs.fullText.empty', { keyword })"
      :description="t('devdocs.fullText.emptyHint')"
    />
    <ol v-else-if="view" class="results__list">
      <li
        v-for="(result, i) in view.results"
        :key="result.path"
        class="hit nw-rise"
        :style="{ '--i': i }"
      >
        <button type="button" class="hit__head" @click="emit('open', result, result.hits[0])">
          <span class="hit__title">{{ result.title }}</span>
          <span class="hit__count">{{ t('devdocs.fullText.count', { n: result.hitCount }) }}</span>
        </button>
        <span v-if="result.trail.length" class="hit__trail">{{ result.trail.join(' › ') }}</span>
        <button
          v-for="(hit, idx) in result.hits"
          :key="`${hit.occurrence}:${idx}`"
          type="button"
          class="hit__snippet"
          :class="{ 'is-heading': hit.heading }"
          @click="emit('open', result, hit)"
        >
          <template v-for="(piece, j) in pieces(hit)" :key="j">
            <mark v-if="piece.mark">{{ piece.text }}</mark>
            <span v-else>{{ piece.text }}</span>
          </template>
        </button>
      </li>
    </ol>
    <p v-if="view && view.total > view.results.length" class="results__more">
      {{ t('devdocs.fullText.truncated', { shown: view.results.length }) }}
    </p>
  </section>
</template>

<style scoped>
.results {
  display: grid;
  align-content: start;
  gap: var(--nw-sp-3);
  min-height: 100%;
  padding: var(--nw-sp-4) var(--nw-sp-6) 96px;
}

.results__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  padding-bottom: var(--nw-sp-3);
  border-bottom: 1px solid var(--nw-border);
}

.results__title {
  min-width: 0;
  overflow: hidden;
  font-size: var(--nw-fs-lg);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.results__meta {
  flex: none;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.results__source {
  margin-left: auto;
}

.results__loading {
  display: grid;
  gap: var(--nw-sp-2);
}

.results__list {
  display: grid;
  gap: var(--nw-sp-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.hit {
  display: grid;
  gap: 2px;
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border-radius: var(--nw-radius-md);
}

.hit__head,
.hit__snippet {
  border: none;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.hit__head {
  display: flex;
  align-items: baseline;
  gap: var(--nw-sp-2);
  padding: 0;
  color: var(--nw-text);
}

.hit__title {
  min-width: 0;
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hit__head:hover .hit__title {
  color: var(--nw-primary);
}

.hit__count {
  flex: none;
  margin-left: auto;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  font-variant-numeric: tabular-nums;
}

.hit__trail {
  overflow: hidden;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hit__snippet {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  margin-top: 2px;
  padding: 2px var(--nw-sp-2);
  border-left: 2px solid var(--nw-border);
  border-radius: 0 var(--nw-radius-sm) var(--nw-radius-sm) 0;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
  line-height: 1.6;
  overflow-wrap: anywhere;
  transition:
    background-color var(--nw-dur) var(--nw-ease),
    color var(--nw-dur) var(--nw-ease);
}

.hit__snippet:hover {
  border-left-color: var(--nw-primary);
  background: var(--nw-bg-strong);
  color: var(--nw-text);
}

.hit__snippet.is-heading {
  font-weight: 600;
}

.hit__snippet mark {
  padding: 0 1px;
  border-radius: 2px;
  background: var(--nw-find-match);
  color: inherit;
}

.results__more {
  margin: 0;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  text-align: center;
}
</style>
