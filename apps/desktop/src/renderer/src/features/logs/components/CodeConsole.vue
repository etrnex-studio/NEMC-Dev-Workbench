<script setup lang="ts">
/** 执行代码：选择客户端或服务端，输入代码执行，结果按时间倒序列出；常用代码可存为快捷指令。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, NPopover, NTab, NTabs, NTag } from 'naive-ui'
import { Play, Trash2 } from 'lucide-vue-next'
import type { CodeSide } from '../../../../../shared/dto/logs'
import type { DebugConsole, RunEntry } from '../composables/use-debug-console'

const props = defineProps<{
  debug: DebugConsole
  /** 不能执行的原因；可以执行时为 null。 */
  blocked: string | null
}>()
const { t } = useI18n()

const SIDES: readonly CodeSide[] = ['client', 'server']
const INDENT = '    '

const d = props.debug
const hasCode = computed(() => d.code.value.trim() !== '')
const firstLine = (code: string): string =>
  code
    .split('\n')
    .find((l) => l.trim())
    ?.trim() ?? ''
const timeOf = (r: RunEntry): string => new Date(r.at).toLocaleTimeString()

/** Ctrl+Enter 执行；Tab 插入四个空格（Python 缩进），不移走焦点。 */
function onKey(event: KeyboardEvent): void {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    if (!props.blocked) void d.execute()
    return
  }
  if (event.key !== 'Tab' || event.shiftKey) return
  const area = event.target as HTMLTextAreaElement
  event.preventDefault()
  area.setRangeText(INDENT, area.selectionStart, area.selectionEnd, 'end')
  d.code.value = area.value
}
</script>

<template>
  <div class="console">
    <div class="debug__editor">
      <div class="debug__row">
        <NTabs
          type="segment"
          size="small"
          class="debug__sides"
          :value="d.side.value"
          @update:value="(v: CodeSide) => (d.side.value = v)"
        >
          <NTab v-for="s in SIDES" :key="s" :name="s">{{ t(`logs.debug.sides.${s}`) }}</NTab>
        </NTabs>
        <NPopover trigger="click" placement="bottom-end" :show-arrow="false">
          <template #trigger>
            <NButton size="small" quaternary>
              {{ t('logs.debug.snippets', { n: d.snippets.value.length }) }}
            </NButton>
          </template>
          <div class="snippets">
            <p v-if="d.snippets.value.length === 0" class="snippets__empty">
              {{ t('logs.debug.noSnippets') }}
            </p>
            <div v-for="s in d.snippets.value" :key="s.name" class="snippet">
              <button type="button" class="snippet__name" @click="d.useSnippet(s)">
                <NTag size="tiny" :bordered="false">{{ t(`logs.debug.sides.${s.side}`) }}</NTag>
                <span class="snippet__text">{{ s.name }}</span>
              </button>
              <NButton
                quaternary
                size="tiny"
                :aria-label="t('logs.debug.removeSnippet')"
                @click="d.removeSnippet(s.name)"
              >
                <template #icon><Trash2 :size="12" /></template>
              </NButton>
            </div>
          </div>
        </NPopover>
      </div>
      <NInput
        type="textarea"
        class="debug__code"
        :value="d.code.value"
        :autosize="{ minRows: 8, maxRows: 16 }"
        :placeholder="t('logs.debug.placeholder')"
        :input-props="{ spellcheck: false, autocomplete: 'off' }"
        @update:value="(v: string) => (d.code.value = v)"
        @keydown="onKey"
      />
      <div class="debug__actions">
        <NButton
          type="primary"
          size="small"
          :disabled="blocked !== null || !hasCode"
          :loading="d.running.value"
          @click="d.execute"
        >
          <template #icon><Play :size="13" /></template>
          {{ t('logs.debug.run') }}
        </NButton>
        <NButton size="small" :disabled="!hasCode" @click="d.saveSnippet">
          {{ t('logs.debug.saveSnippet') }}
        </NButton>
      </div>
      <p class="debug__hint" :class="{ 'is-blocked': blocked }">
        {{ blocked ?? t('logs.debug.hint') }}
      </p>
    </div>
    <div class="debug__results-head">
      <span>{{ t('logs.debug.results') }}</span>
      <NButton
        quaternary
        size="tiny"
        :disabled="d.results.value.length === 0"
        @click="d.clearResults"
      >
        {{ t('logs.debug.clear') }}
      </NButton>
    </div>
    <p v-if="d.results.value.length === 0" class="debug__empty">{{ t('logs.debug.noResults') }}</p>
    <ul v-else class="results">
      <li v-for="r in d.results.value" :key="r.id" class="result" :class="{ 'is-error': !r.ok }">
        <div class="result__meta">
          <NTag size="tiny" :bordered="false" :type="r.ok ? 'success' : 'error'">
            {{ t(`logs.debug.sides.${r.side}`) }}
          </NTag>
          <span>{{ timeOf(r) }}</span>
          <span>{{ t('logs.debug.duration', { ms: r.durationMs }) }}</span>
        </div>
        <code class="result__code nw-selectable">{{ firstLine(r.code) }}</code>
        <pre class="result__output nw-selectable">{{
          r.output || t('logs.debug.emptyOutput')
        }}</pre>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.console {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  min-height: 0;
}

.debug__editor {
  display: grid;
  gap: var(--nw-sp-2);
  padding: 0 var(--nw-sp-3) var(--nw-sp-3);
  border-bottom: 1px solid var(--nw-border);
}

.debug__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-2);
}

.debug__sides {
  width: auto;
}

.debug__code :deep(textarea) {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  tab-size: 4;
}

.debug__actions {
  display: flex;
  gap: var(--nw-sp-2);
}

.debug__hint {
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.debug__hint.is-blocked {
  color: var(--nw-warning);
}

.debug__results-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--nw-sp-2) var(--nw-sp-3);
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
}

.debug__empty {
  margin: 0;
  padding: 0 var(--nw-sp-3);
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.results {
  display: grid;
  align-content: start;
  gap: var(--nw-sp-2);
  margin: 0;
  padding: 0 var(--nw-sp-3) var(--nw-sp-3);
  overflow-y: auto;
  list-style: none;
}

.result {
  display: grid;
  gap: 4px;
  padding: var(--nw-sp-2);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.result.is-error {
  border-color: var(--nw-error-soft);
}

.result__meta {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.result__code {
  overflow: hidden;
  color: var(--nw-text-3);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.result__output {
  max-height: 220px;
  margin: 0;
  overflow: auto;
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  white-space: pre-wrap;
  word-break: break-all;
}

.result.is-error .result__output {
  color: var(--nw-error);
}

.snippets {
  display: grid;
  gap: 2px;
  width: 300px;
  max-height: 320px;
  overflow-y: auto;
}

.snippets__empty {
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.snippet {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
}

.snippet__name {
  display: flex;
  flex: 1;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
  padding: 4px 6px;
  border: 0;
  border-radius: var(--nw-radius-sm);
  background: none;
  color: var(--nw-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.snippet__name:hover {
  background: var(--nw-bg-strong);
}

.snippet__text {
  overflow: hidden;
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
