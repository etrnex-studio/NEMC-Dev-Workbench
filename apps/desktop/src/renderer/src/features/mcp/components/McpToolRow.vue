<script setup lang="ts">
/** 单个 MCP 工具权限行：内置工具与插件工具共用，展示名称、风险与核心标签、等宽标识、说明及三段开关。 */
import { useI18n } from 'vue-i18n'
import { NTag } from 'naive-ui'
import type { McpPermission, McpToolView } from '../../../../../shared/dto/mcp'
import { MCP_RISK_TONES } from './mcp-tools-groups'
import PermissionSwitch from './PermissionSwitch.vue'

defineProps<{
  tool: McpToolView
  title: string
  description: string
  index: number
  indented?: boolean
}>()

const emit = defineEmits<{ change: [permission: McpPermission] }>()
const { t } = useI18n()
</script>

<template>
  <li class="tool nw-rise" :class="{ 'is-indented': indented }" :style="{ '--i': index }">
    <div class="tool__text">
      <div class="tool__title">
        <span class="tool__label" :title="title">{{ title }}</span>
        <span v-if="tool.risk === 'read'" class="tool__badge">
          {{ t(`mcp.risks.${tool.risk}`) }}
        </span>
        <NTag
          v-else
          size="tiny"
          :bordered="false"
          :type="MCP_RISK_TONES[tool.risk]"
          class="tool__tag"
        >
          {{ t(`mcp.risks.${tool.risk}`) }}
        </NTag>
        <NTag
          v-if="tool.pluginTier === 'core'"
          size="tiny"
          :bordered="false"
          type="info"
          class="tool__tag"
        >
          {{ t('mcp.pluginsSection.coreTag') }}
        </NTag>
      </div>
      <div class="tool__meta">
        <code class="tool__name" :title="tool.name">{{ tool.name }}</code>
        <span v-if="description" class="tool__desc" :title="description">{{ description }}</span>
      </div>
    </div>
    <PermissionSwitch
      class="tool__switch"
      :value="tool.permission"
      :choices="tool.choices"
      :locked-hint="t('mcp.tools.allowLocked')"
      @change="(p) => emit('change', p)"
    />
  </li>
</template>

<style scoped>
.tool {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  min-width: 0;
  padding: 10px 0 10px var(--nw-sp-6);
  border-top: 1px solid var(--nw-border);
}

.tool.is-indented {
  padding-left: calc(var(--nw-sp-6) + var(--nw-sp-2));
}

.tool:first-child {
  border-top: 0;
}

.tool__text {
  flex: 1 1 auto;
  display: grid;
  gap: 2px;
  min-width: 0;
}

.tool__title {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.tool__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tool__tag {
  flex: none;
}

.tool__badge {
  flex: none;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  white-space: nowrap;
}

.tool__meta {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
  overflow: hidden;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.tool__name {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--nw-mono);
  color: var(--nw-text-2);
}

.tool__desc {
  flex: 1 1 80px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tool__switch {
  flex: none;
}
</style>
