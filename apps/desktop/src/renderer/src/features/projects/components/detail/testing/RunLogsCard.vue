<script setup lang="ts">
/** 运行日志：本项目各存档保存下来的历史日志（存在测试数据目录，不在项目里），在日志窗口中打开。 */
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard } from 'naive-ui'
import { AppWindow, FileText } from 'lucide-vue-next'
import type { LogHistoryEntry } from '../../../../../../../shared/dto/logs'
import { useRequest } from '../../../../../composables/use-request'
import { formatBytes } from '../../../../../components/base/format-bytes'
import { relativeLabel } from '../../../project-time'
import { projectsApi } from '../../../projects-api'

const props = defineProps<{
  projectId: string
  /** 变化时重新读取（例如有实例结束）。 */
  revision: string
}>()
const { t } = useI18n()
const { run } = useRequest()
const entries = ref<readonly LogHistoryEntry[]>([])
const SHOWN = 8

async function load(): Promise<void> {
  entries.value = (await run(() => projectsApi.logsHistory(props.projectId))) ?? []
}

async function open(entry: LogHistoryEntry): Promise<void> {
  const source = await run(() => projectsApi.logsOpenHistory(props.projectId, entry.file))
  if (source) await run(() => projectsApi.logsOpenWindow(source.id))
}

watch(() => [props.projectId, props.revision], load)
onMounted(load)
</script>

<template>
  <NCard size="small" :title="t('projects.testing.runLogs')">
    <template #header-extra>
      <NButton size="small" quaternary @click="run(() => projectsApi.logsOpenWindow(null))">
        <template #icon><AppWindow :size="14" /></template>
        {{ t('projects.testing.logWindow') }}
      </NButton>
    </template>
    <p v-if="entries.length === 0" class="empty">{{ t('projects.testing.noRunLogs') }}</p>
    <ul v-else class="logs">
      <li v-for="e in entries.slice(0, SHOWN)" :key="e.file" class="log">
        <FileText :size="14" class="log__icon" />
        <span class="log__name">{{ e.saveName }}</span>
        <span class="log__meta">{{ relativeLabel(t, e.startedAt, Date.now()) }}</span>
        <span class="log__meta">{{ formatBytes(e.size) }}</span>
        <NButton size="tiny" quaternary @click="open(e)">{{
          t('projects.testing.viewLog')
        }}</NButton>
      </li>
    </ul>
    <p v-if="entries.length > SHOWN" class="more">
      {{ t('projects.testing.moreLogs', { n: entries.length - SHOWN }) }}
    </p>
  </NCard>
</template>

<style scoped>
.empty,
.more {
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.logs {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.log {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto auto;
  align-items: center;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-1) 0;
}

.log__icon,
.log__meta {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.log__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
