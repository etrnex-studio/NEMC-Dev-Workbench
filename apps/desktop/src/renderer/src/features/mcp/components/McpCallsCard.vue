<script setup lang="ts">
/** 最近的调用：默认收起，标题旁显示条数与最近一次；展开后列出时间、Agent、工具与结果、耗时。新的一条从顶部淡入。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTag } from 'naive-ui'
import type { McpCallOutcome, McpCallView } from '../../../../../shared/dto/mcp'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import CollapsibleCard from '../../../components/base/CollapsibleCard.vue'
import StatusDot from '../../../components/base/StatusDot.vue'
import { formatDateTimeSec } from '../../../lib/date-format'

const props = defineProps<{ calls: readonly McpCallView[] | null }>()
const { t, te } = useI18n()

const TONES: Record<McpCallOutcome, 'success' | 'error' | 'warning' | 'default'> = {
  ok: 'success',
  failed: 'error',
  invalid: 'warning',
  disabled: 'default',
  denied: 'warning',
  timeout: 'warning',
  busy: 'warning',
  accountChanged: 'warning'
}

const toolTitle = (name: string) =>
  te(`mcp.toolNames.${name}.title`) ? t(`mcp.toolNames.${name}.title`) : name
const latest = computed(() => props.calls?.[0] ?? null)
const summary = computed(() =>
  latest.value
    ? t('mcp.calls.summary', {
        n: props.calls?.length ?? 0,
        tool: toolTitle(latest.value.tool),
        time: formatDateTimeSec(latest.value.at)
      })
    : ''
)
</script>

<template>
  <CollapsibleCard :title="t('mcp.calls.title')" :help="t('mcp.calls.help')">
    <template #summary>
      <template v-if="latest">
        <span>{{ summary }}</span>
        <span v-if="latest.outcome === 'ok'" class="outcome-ok">
          <StatusDot tone="success" />
          {{ t(`mcp.calls.outcomes.${latest.outcome}`) }}
        </span>
        <NTag v-else size="tiny" :bordered="false" :type="TONES[latest.outcome]">
          {{ t(`mcp.calls.outcomes.${latest.outcome}`) }}
        </NTag>
      </template>
      <span v-else-if="calls">{{ t('mcp.calls.empty') }}</span>
    </template>
    <AsyncReveal :ready="calls !== null">
      <p v-if="!calls?.length" class="empty">{{ t('mcp.calls.empty') }}</p>
      <TransitionGroup v-else tag="ul" name="nw-fade" class="calls">
        <li v-for="c in calls" :key="`${c.at}-${c.tool}`" class="call">
          <span class="call__time">{{ formatDateTimeSec(c.at) }}</span>
          <span class="call__client">{{ c.client ?? t('mcp.server.unnamed') }}</span>
          <span class="call__tool">
            {{ toolTitle(c.tool) }}
            <code>{{ c.tool }}</code>
          </span>
          <span v-if="c.outcome === 'ok'" class="outcome-ok">
            <StatusDot tone="success" />
            {{ t(`mcp.calls.outcomes.${c.outcome}`) }}
          </span>
          <NTag v-else size="small" :bordered="false" :type="TONES[c.outcome]">
            {{ t(`mcp.calls.outcomes.${c.outcome}`) }}
          </NTag>
          <span class="call__ms">{{ t('mcp.calls.ms', { ms: c.ms }) }}</span>
        </li>
      </TransitionGroup>
    </AsyncReveal>
  </CollapsibleCard>
</template>

<style scoped>
.empty {
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.calls {
  display: grid;
  max-height: 320px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.call {
  display: grid;
  grid-template-columns: 150px minmax(0, 140px) minmax(0, 1fr) 96px 72px;
  align-items: center;
  gap: var(--nw-sp-3);
  min-height: 32px;
  border-top: 1px solid var(--nw-border);
  font-size: var(--nw-fs-sm);
}

.outcome-ok {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
  white-space: nowrap;
}

.call:first-child {
  border-top: 0;
}

.call__time,
.call__ms {
  font-family: var(--nw-mono);
  color: var(--nw-text-3);
  font-variant-numeric: tabular-nums;
}

.call__ms {
  text-align: right;
}

.call__client,
.call__tool {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.call__tool code {
  margin-left: var(--nw-sp-1);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
</style>
