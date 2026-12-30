<script setup lang="ts">
/** 运行中实例的操作按钮：动态调试（开关面板）、性能监测（Native 性能分析 / Tracy 实时连接）与动态重载（下拉选择）、停止。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDropdown } from 'naive-ui'
import { ChevronDown, Gauge, RotateCw, Square, SquareTerminal } from 'lucide-vue-next'
import type { TestReloadKind } from '../../../../../shared/dto/testing'
import type { PerfKind } from '../composables/use-instance-actions'

defineProps<{
  debugOpen: boolean
  busy: TestReloadKind | 'stop' | null
}>()
const emit = defineEmits<{
  debug: []
  perf: [kind: PerfKind]
  reload: [kind: TestReloadKind]
  stop: []
}>()
const { t } = useI18n()

const RELOADS: readonly TestReloadKind[] = [
  'scripts',
  'resources',
  'shaders',
  'materials',
  'particles'
]
const reloadOptions = computed(() =>
  RELOADS.map((key) => ({ key, label: t(`logs.reloadKinds.${key}`) }))
)
const PERF_KINDS: readonly PerfKind[] = ['native', 'tracy']
const perfOptions = computed(() =>
  PERF_KINDS.map((key) => ({ key, label: t(`logs.perfKinds.${key}`) }))
)
const reloading = (busy: TestReloadKind | 'stop' | null): boolean =>
  busy !== null && busy !== 'stop'
</script>

<template>
  <div class="actions">
    <NButton
      size="small"
      :type="debugOpen ? 'primary' : 'default'"
      :ghost="debugOpen"
      @click="emit('debug')"
    >
      <template #icon><SquareTerminal :size="14" /></template>
      {{ t('logs.debug.toggle') }}
    </NButton>
    <NDropdown
      trigger="click"
      :options="perfOptions"
      @select="(key: PerfKind) => emit('perf', key)"
    >
      <NButton size="small">
        <template #icon><Gauge :size="14" /></template>
        {{ t('logs.perfMenu') }}
        <ChevronDown :size="13" class="caret" />
      </NButton>
    </NDropdown>
    <NDropdown
      trigger="click"
      :options="reloadOptions"
      @select="(key: TestReloadKind) => emit('reload', key)"
    >
      <NButton size="small" :loading="reloading(busy)">
        <template #icon><RotateCw :size="14" /></template>
        {{ t('logs.reloadMenu') }}
        <ChevronDown :size="13" class="caret" />
      </NButton>
    </NDropdown>
    <NButton size="small" type="warning" ghost :loading="busy === 'stop'" @click="emit('stop')">
      <template #icon><Square :size="12" /></template>
      {{ t('logs.stop') }}
    </NButton>
  </div>
</template>

<style scoped>
.actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--nw-sp-2);
}

.caret {
  margin-left: 4px;
  opacity: 0.7;
}
</style>
