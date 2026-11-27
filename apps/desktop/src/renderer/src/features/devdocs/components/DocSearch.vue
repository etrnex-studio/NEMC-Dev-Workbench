<script setup lang="ts">
/**
 * 部分内搜索：下拉第一项为“搜索全文”（回车或“搜索”按钮执行），其下是页面标题与小节标题的匹配，
 * 选中后打开对应页并跳到小节。
 */
import { computed, h, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAutoComplete, NButton, type AutoCompleteOption } from 'naive-ui'
import { TextSearch } from 'lucide-vue-next'
import type { DocPageEntry } from '../../../../../shared/dto/devdocs'
import { searchDocs, type DocHit } from '../markdown/search'

/** 与主进程的关键词校验一致。 */
const MAX_KEYWORD = 64
// 标题匹配的值是 JSON（以 { 开头），这个值不会与它重复
const FULL_TEXT = '#full-text'

const props = defineProps<{ pages: readonly DocPageEntry[]; sectionLabel: string }>()
const emit = defineEmits<{ open: [hit: DocHit]; search: [keyword: string] }>()
const { t } = useI18n()
const query = ref('')
const keyword = computed(() => query.value.trim())

const hits = computed(() => searchDocs(props.pages, query.value))
// 选项的值自带结果内容：不能按序号回查；不设 label，选中后输入框不会被改写
const options = computed<AutoCompleteOption[]>(() => [
  { value: FULL_TEXT },
  ...hits.value.map((hit) => ({ value: JSON.stringify(hit) }))
])

const parse = (value: unknown): DocHit | null => {
  try {
    return JSON.parse(String(value)) as DocHit
  } catch {
    return null
  }
}

function renderLabel(option: AutoCompleteOption) {
  if (option.value === FULL_TEXT) {
    return h('div', { class: 'doc-hit doc-hit--full' }, [
      h(TextSearch, { size: 15 }),
      h(
        'span',
        { class: 'doc-hit__main' },
        t('devdocs.fullText.option', { keyword: keyword.value })
      )
    ])
  }
  const hit = parse(option.value)
  if (!hit) return ''
  return h('div', { class: 'doc-hit' }, [
    h('span', { class: 'doc-hit__main' }, hit.heading ?? hit.title),
    hit.heading ? h('span', { class: 'doc-hit__page' }, hit.title) : null
  ])
}

function searchText(): void {
  if (keyword.value) emit('search', keyword.value)
}

function choose(value: string | number): void {
  if (value === FULL_TEXT) return searchText()
  const hit = parse(value)
  query.value = ''
  if (hit) emit('open', hit)
}
</script>

<template>
  <div class="search">
    <NAutoComplete
      :value="query"
      class="search__input"
      size="small"
      clearable
      blur-after-select
      :options="options"
      :render-label="renderLabel"
      :input-props="{ maxlength: MAX_KEYWORD }"
      :get-show="(v: string) => v.trim() !== ''"
      :placeholder="t('devdocs.searchIn', { section: sectionLabel })"
      @update:value="(v: string | null) => (query = v ?? '')"
      @select="choose"
    />
    <NButton size="small" type="primary" :disabled="!keyword" @click="searchText">
      {{ t('devdocs.search') }}
    </NButton>
  </div>
</template>

<style scoped>
.search {
  display: flex;
  gap: var(--nw-sp-2);
}

.search__input {
  width: 280px;
}

:global(.doc-hit) {
  display: grid;
  line-height: 1.4;
}

:global(.doc-hit--full) {
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: var(--nw-sp-2);
  color: var(--nw-primary);
  font-weight: 600;
}

:global(.doc-hit--full .doc-hit__main) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:global(.doc-hit__page) {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
</style>
