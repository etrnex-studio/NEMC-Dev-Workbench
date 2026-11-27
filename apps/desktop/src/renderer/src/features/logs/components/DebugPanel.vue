<script setup lang="ts">
/** 动态调试面板：执行代码与 JSON UI 检查两页；在日志窗口最右侧，打开时窗口向外加宽。 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NTab, NTabs } from 'naive-ui'
import { SquareTerminal, X } from 'lucide-vue-next'
import type { DebugConsole } from '../composables/use-debug-console'
import CodeConsole from './CodeConsole.vue'
import JsonUiPanel from './JsonUiPanel.vue'

defineProps<{
  debug: DebugConsole
  sourceId: string | null
  /** 不能执行的原因；可以执行时为 null。 */
  blocked: string | null
}>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const PAGES = ['code', 'ui'] as const
const page = ref<(typeof PAGES)[number]>('code')
</script>

<template>
  <aside class="debug">
    <header class="debug__head">
      <span class="debug__title">
        <SquareTerminal :size="15" />
        {{ t('logs.debug.title') }}
      </span>
      <NButton quaternary size="small" :aria-label="t('logs.debug.close')" @click="emit('close')">
        <template #icon><X :size="14" /></template>
      </NButton>
    </header>
    <NTabs v-model:value="page" type="line" size="small" class="debug__pages">
      <NTab v-for="p in PAGES" :key="p" :name="p">{{ t(`logs.debug.pages.${p}`) }}</NTab>
    </NTabs>
    <CodeConsole v-if="page === 'code'" :debug="debug" :blocked="blocked" />
    <JsonUiPanel v-else :source-id="sourceId" :blocked="blocked" />
  </aside>
</template>

<style scoped>
.debug {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  min-height: 0;
  border-left: 1px solid var(--nw-border);
  background: var(--nw-bg-base);
}

.debug__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--nw-sp-3) var(--nw-sp-3) var(--nw-sp-1);
}

.debug__title {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  font-weight: 600;
}

.debug__pages {
  padding: 0 var(--nw-sp-3) var(--nw-sp-2);
}
</style>
