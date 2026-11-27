<script setup lang="ts">
/** 工具与权限：按分组列出全部工具，每个工具一行三段开关；分组标题上的开关一次设置整组（不支持的工具跳过）。 */
import { computed, onMounted, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { NButton, NCard, NCollapseTransition, NTag } from 'naive-ui'
import {
  MCP_TOOL_GROUPS,
  type McpPermission,
  type McpRisk,
  type McpToolGroup,
  type McpToolView
} from '../../../../../shared/dto/mcp'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import CardTitle from '../../../components/base/CardTitle.vue'
import { useMcpTools } from '../composables/use-mcp'
import PermissionSwitch from './PermissionSwitch.vue'

const { t } = useI18n()
const mcp = useMcpTools()
/** 收起的分组；默认全部收起，分组标题行已经显示数量与整组开关。 */
const collapsed = reactive(new Set<McpToolGroup>(MCP_TOOL_GROUPS))

const RISK_TONES: Record<McpRisk, 'default' | 'info' | 'warning' | 'error'> = {
  read: 'default',
  local: 'info',
  write: 'warning',
  platform: 'error'
}

const groups = computed(() =>
  MCP_TOOL_GROUPS.map((group) => {
    const tools = (mcp.tools.value ?? []).filter((tool) => tool.group === group)
    const count = (p: McpPermission) => tools.filter((tool) => tool.permission === p).length
    const first = tools[0]?.permission ?? null
    return {
      group,
      tools,
      counts: {
        total: tools.length,
        allow: count('allow'),
        ask: count('ask'),
        deny: count('deny')
      },
      value: tools.every((tool) => tool.permission === first) ? first : null
    }
  })
)

function setGroup(tools: readonly McpToolView[], permission: McpPermission): void {
  const names = tools.filter((tool) => tool.choices.includes(permission)).map((tool) => tool.name)
  if (names.length) void mcp.setPermission(names, permission)
}

function toggle(group: McpToolGroup): void {
  if (collapsed.has(group)) collapsed.delete(group)
  else collapsed.add(group)
}

onMounted(mcp.load)
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('mcp.tools.title')" :help="t('mcp.tools.help')" />
    </template>
    <template #header-extra>
      <NButton size="small" quaternary :disabled="!mcp.tools.value" @click="mcp.reset">
        {{ t('mcp.tools.reset') }}
      </NButton>
    </template>
    <AsyncReveal :ready="mcp.tools.value !== null">
      <div class="groups">
        <section v-for="g in groups" :key="g.group" class="group">
          <header class="group__head">
            <button
              type="button"
              class="group__toggle"
              :aria-expanded="!collapsed.has(g.group)"
              :aria-label="t(collapsed.has(g.group) ? 'mcp.tools.expand' : 'mcp.tools.collapse')"
              @click="toggle(g.group)"
            >
              <ChevronRight
                :size="16"
                class="group__chevron"
                :class="{ 'is-open': !collapsed.has(g.group) }"
              />
              <span class="group__name">{{ t(`mcp.groups.${g.group}`) }}</span>
              <span class="group__summary">{{ t('mcp.tools.summary', g.counts) }}</span>
            </button>
            <PermissionSwitch
              :value="g.value"
              :choices="['allow', 'ask', 'deny']"
              @change="(p) => setGroup(g.tools, p)"
            />
          </header>
          <NCollapseTransition :show="!collapsed.has(g.group)">
            <ul class="tools">
              <li
                v-for="(tool, i) in g.tools"
                :key="tool.name"
                class="tool nw-rise"
                :style="{ '--i': i }"
              >
                <div class="tool__text">
                  <div class="tool__title">
                    <span>{{ t(`mcp.toolNames.${tool.name}.title`) }}</span>
                    <NTag size="tiny" :bordered="false" :type="RISK_TONES[tool.risk]">
                      {{ t(`mcp.risks.${tool.risk}`) }}
                    </NTag>
                  </div>
                  <div class="tool__meta">
                    <code class="tool__name">{{ tool.name }}</code>
                    <span>{{ t(`mcp.toolNames.${tool.name}.desc`) }}</span>
                  </div>
                </div>
                <PermissionSwitch
                  :value="tool.permission"
                  :choices="tool.choices"
                  :locked-hint="t('mcp.tools.allowLocked')"
                  @change="(p) => mcp.setPermission([tool.name], p)"
                />
              </li>
            </ul>
          </NCollapseTransition>
        </section>
      </div>
    </AsyncReveal>
  </NCard>
</template>

<style scoped>
.groups {
  display: grid;
  gap: var(--nw-sp-2);
}

.group {
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.group__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-2) var(--nw-sp-3);
}

.group__toggle {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--nw-text);
  font: inherit;
  cursor: pointer;
}

.group__chevron {
  flex: none;
  color: var(--nw-text-3);
  transition: transform var(--nw-dur) var(--nw-ease);
}

.group__chevron.is-open {
  transform: rotate(90deg);
}

.group__name {
  font-weight: 600;
}

.group__summary {
  overflow: hidden;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.tools {
  display: grid;
  margin: 0;
  padding: 0 var(--nw-sp-3) var(--nw-sp-2);
  list-style: none;
}

.tool {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-2) 0 var(--nw-sp-2) var(--nw-sp-6);
  border-top: 1px solid var(--nw-border);
}

.tool__text {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.tool__title {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.tool__meta {
  display: flex;
  gap: var(--nw-sp-2);
  overflow: hidden;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.tool__name {
  flex: none;
  font-family: var(--nw-mono);
  color: var(--nw-text-2);
}
</style>
