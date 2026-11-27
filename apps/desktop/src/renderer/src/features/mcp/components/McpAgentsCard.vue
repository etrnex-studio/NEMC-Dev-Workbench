<script setup lang="ts">
/**
 * 写入 Agent 配置：默认收起，标题旁显示已写入与需要更新的数量；展开后每个 Agent 一行（名称、配置文件、状态与操作），
 * 这台电脑上没有的 Agent 锁定，不隐藏。
 */
import { computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NTag } from 'naive-ui'
import type { McpAgentStatus } from '../../../../../shared/dto/mcp'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import CollapsibleCard from '../../../components/base/CollapsibleCard.vue'
import MarqueeText from '../../../components/base/MarqueeText.vue'
import { useMcpAgents } from '../composables/use-mcp'

const TONES: Record<McpAgentStatus, 'success' | 'warning' | 'default'> = {
  installed: 'success',
  outdated: 'warning',
  absent: 'default'
}

const { t } = useI18n()
/** revision 变化（端口或令牌变了）时重新读取各 Agent 的状态。 */
const props = defineProps<{ revision: number }>()
const mcp = useMcpAgents()
watch(() => props.revision, mcp.load)
onMounted(mcp.load)

const summary = computed(() => {
  const list = mcp.agents.value ?? []
  const count = (status: McpAgentStatus) => list.filter((a) => a.status === status).length
  return {
    installed: count('installed'),
    outdated: count('outdated'),
    detected: list.filter((a) => a.detected).length,
    total: list.length
  }
})
</script>

<template>
  <CollapsibleCard :title="t('mcp.agents.title')" :help="t('mcp.agents.help')">
    <template #summary>
      <template v-if="mcp.agents.value">
        <span>{{ t('mcp.agents.summary', summary) }}</span>
        <NTag v-if="summary.outdated" size="tiny" :bordered="false" type="warning">
          {{ t('mcp.agents.outdatedCount', { n: summary.outdated }) }}
        </NTag>
      </template>
    </template>
    <AsyncReveal :ready="mcp.agents.value !== null">
      <ul class="agents">
        <li
          v-for="(a, i) in mcp.agents.value ?? []"
          :key="a.id"
          class="agent nw-rise"
          :class="{ 'is-missing': !a.detected }"
          :style="{ '--i': i }"
        >
          <div class="agent__text">
            <span class="agent__name">
              {{ a.name }}
              <NTag v-if="a.transport === 'stdio'" size="tiny" :bordered="false" type="info">
                {{ t('mcp.agents.bridge') }}
              </NTag>
            </span>
            <MarqueeText class="agent__path" :text="a.configPath" />
          </div>
          <Transition name="nw-fade" mode="out-in">
            <NTag
              v-if="a.detected"
              :key="a.status"
              size="small"
              :bordered="false"
              :type="TONES[a.status]"
            >
              {{ t(`mcp.agents.status.${a.status}`) }}
            </NTag>
            <span v-else class="agent__missing" :title="t('mcp.agents.notDetectedHint')">
              {{ t('mcp.agents.notDetected') }}
            </span>
          </Transition>
          <div class="agent__actions">
            <NButton
              size="small"
              :type="a.status === 'installed' ? 'default' : 'primary'"
              :secondary="a.status !== 'installed'"
              :disabled="!a.detected || a.status === 'installed' || mcp.working.value !== null"
              :loading="mcp.working.value === a.id"
              @click="mcp.install(a)"
            >
              {{ t(a.status === 'outdated' ? 'mcp.agents.update' : 'mcp.agents.install') }}
            </NButton>
            <NButton
              size="small"
              quaternary
              :disabled="a.status === 'absent' || mcp.working.value !== null"
              @click="mcp.remove(a)"
            >
              {{ t('mcp.agents.remove') }}
            </NButton>
          </div>
        </li>
      </ul>
    </AsyncReveal>
  </CollapsibleCard>
</template>

<style scoped>
.agents {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

.agent {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 88px auto;
  align-items: center;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-2) 0;
  border-top: 1px solid var(--nw-border);
  transition: opacity var(--nw-dur) var(--nw-ease);
}

.agent:first-child {
  border-top: 0;
}

.agent.is-missing .agent__text {
  opacity: 0.55;
}

.agent__text {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.agent__name {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  font-weight: 600;
}

.agent__path {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.agent__missing {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.agent__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-1);
}
</style>
