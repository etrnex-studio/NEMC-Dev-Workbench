<script setup lang="ts">
/** 插件 MCP 独立分区：按插件边界隔离权限、支持显式子分组嵌套折叠，仅提供跨插件全部停用与防膨胀提示。 */
import { reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { NAlert, NButton, NTag } from 'naive-ui'
import type { PluginTrustLevel } from '@workbench/plugin-contract'
import type { McpPermission, McpToolView } from '../../../../../shared/dto/mcp'
import FilterChip from '../../../components/base/FilterChip.vue'
import HelpTip from '../../../components/base/HelpTip.vue'
import { collapseTransition } from '../../../lib/collapse-transition'
import {
  isPluginOuterExpanded,
  isPluginSubGroupExpanded,
  type PluginMcpSectionItem,
  type PluginMcpSectionsResult
} from './mcp-tools-groups'
import McpToolRow from './McpToolRow.vue'
import PermissionSwitch from './PermissionSwitch.vue'

const TRUST_TONES: Record<PluginTrustLevel, 'success' | 'info' | 'warning' | 'default'> = {
  official: 'success',
  verified: 'info',
  community: 'warning',
  local: 'default'
}

const props = defineProps<{
  result: PluginMcpSectionsResult
  isSearching: boolean
  enabledOnly: boolean
  toolTitle: (tool: McpToolView) => string
  toolDesc: (tool: McpToolView) => string
}>()

const emit = defineEmits<{
  'update:enabledOnly': [value: boolean]
  setPermission: [names: readonly string[], permission: McpPermission]
  switchCompact: []
}>()

const { t } = useI18n()
const pluginOverrides = reactive(new Map<string, boolean>())
const subGroupOverrides = reactive(new Map<string, boolean>())

watch(
  () => props.enabledOnly,
  (next) => {
    if (!next) return
    pluginOverrides.clear()
    subGroupOverrides.clear()
  }
)

const pluginBadge = (plugin: PluginMcpSectionItem) =>
  plugin.sourceKind === 'dev-dir'
    ? { label: t('plugins.sourceKind.devDir'), type: 'default' as const }
    : { label: t(`plugins.trust.${plugin.trustLevel}`), type: TRUST_TONES[plugin.trustLevel] }

const pluginOpen = (plugin: PluginMcpSectionItem): boolean =>
  isPluginOuterExpanded({
    pluginId: plugin.pluginId,
    hasExplicitGroups: plugin.hasExplicitGroups,
    manyPlugins: props.result.manyPlugins,
    isSearching: props.isSearching,
    enabledOnly: props.enabledOnly,
    overrides: pluginOverrides
  })

const togglePlugin = (plugin: PluginMcpSectionItem): void => {
  if (!props.isSearching) pluginOverrides.set(plugin.pluginId, !pluginOpen(plugin))
}

const subGroupOpen = (pluginId: string, subId: string): boolean =>
  isPluginSubGroupExpanded({
    key: `${pluginId}:${subId}`,
    isSearching: props.isSearching,
    enabledOnly: props.enabledOnly,
    overrides: subGroupOverrides
  })

const toggleSubGroup = (pluginId: string, subId: string): void => {
  if (!props.isSearching) {
    subGroupOverrides.set(`${pluginId}:${subId}`, !subGroupOpen(pluginId, subId))
  }
}

const pluginSummary = (plugin: PluginMcpSectionItem): string =>
  plugin.hasExplicitGroups
    ? t('mcp.pluginsSection.pluginGroupSummary', {
        groups: plugin.subGroups.length,
        ...plugin.counts
      })
    : t('mcp.tools.summary', plugin.counts)

function setBatch(tools: readonly McpToolView[], permission: McpPermission): void {
  const names = tools.filter((tool) => tool.choices.includes(permission)).map((tool) => tool.name)
  if (names.length > 0) emit('setPermission', names, permission)
}

function denyAllPlugins(): void {
  if (props.result.enabledToolNames.length > 0) {
    emit('setPermission', props.result.enabledToolNames, 'deny')
  }
}
</script>

<template>
  <section class="plugin-sec">
    <header class="plugin-sec__head">
      <div class="plugin-sec__title-wrap">
        <span class="plugin-sec__title">{{ t('mcp.pluginsSection.title') }}</span>
        <HelpTip :text="t('mcp.pluginsGroup.defaultDenyNote')" />
        <span v-if="result.totalPluginCount > 0" class="plugin-sec__summary">
          {{
            t('mcp.pluginsSection.summary', {
              plugins: result.totalPluginCount,
              total: result.totalToolCount,
              enabled: result.totalEnabledCount
            })
          }}
        </span>
      </div>
      <div class="plugin-sec__actions">
        <FilterChip
          :label="t('mcp.pluginsSection.enabledOnly')"
          :count="result.totalEnabledCount"
          :active="enabledOnly"
          @select="emit('update:enabledOnly', !enabledOnly)"
        />
        <NButton
          size="tiny"
          secondary
          :disabled="result.enabledToolNames.length === 0"
          @click="denyAllPlugins"
        >
          {{ t('mcp.pluginsSection.denyAll') }}
        </NButton>
      </div>
    </header>

    <NAlert v-if="result.showFullModeWarning" type="info" :bordered="false">
      <div class="plugin-sec__banner">
        <span>{{
          t('mcp.pluginsSection.fullModeBanner', { count: result.totalEnabledCount })
        }}</span>
        <NButton size="tiny" secondary class="shrink-0" @click="emit('switchCompact')">
          {{ t('mcp.pluginsSection.switchCompact') }}
        </NButton>
      </div>
    </NAlert>

    <div v-if="result.totalPluginCount === 0 && !isSearching" class="plugin-sec__empty">
      {{ t('mcp.pluginsGroup.empty') }}
    </div>
    <div
      v-else-if="result.plugins.length === 0 && enabledOnly && !isSearching"
      class="plugin-sec__empty"
    >
      {{ t('mcp.pluginsSection.emptyEnabled') }}
    </div>

    <div v-else-if="result.plugins.length > 0" class="groups">
      <section
        v-for="plugin in result.plugins"
        :key="plugin.pluginId"
        class="group"
        :class="{ 'is-open': pluginOpen(plugin) }"
      >
        <header class="group__head">
          <button
            type="button"
            class="group__toggle"
            :aria-expanded="pluginOpen(plugin)"
            :aria-label="t(pluginOpen(plugin) ? 'mcp.tools.collapse' : 'mcp.tools.expand')"
            @click="togglePlugin(plugin)"
          >
            <ChevronRight
              :size="16"
              class="group__chevron"
              :class="{ 'is-open': pluginOpen(plugin) }"
            />
            <span class="group__name" :title="plugin.pluginName">{{ plugin.pluginName }}</span>
            <NTag size="tiny" :bordered="false" :type="pluginBadge(plugin).type" class="shrink-0">
              {{ pluginBadge(plugin).label }}
            </NTag>
            <span class="group__summary" :title="pluginSummary(plugin)">
              {{ pluginSummary(plugin) }}
            </span>
          </button>
          <PermissionSwitch
            class="shrink-0"
            :value="plugin.value"
            :choices="['allow', 'ask', 'deny']"
            :disabled="plugin.allVisibleTools.length === 0"
            @change="(p) => setBatch(plugin.allVisibleTools, p)"
          />
        </header>

        <Transition v-if="!plugin.hasExplicitGroups" name="nw-collapse" v-bind="collapseTransition">
          <div v-if="pluginOpen(plugin)" class="group__body">
            <ul class="tools">
              <McpToolRow
                v-for="(tool, i) in plugin.directTools"
                :key="tool.name"
                :tool="tool"
                :title="toolTitle(tool)"
                :description="toolDesc(tool)"
                :index="i"
                @change="(p) => emit('setPermission', [tool.name], p)"
              />
            </ul>
          </div>
        </Transition>

        <Transition v-else name="nw-grid-collapse">
          <div v-if="pluginOpen(plugin)" class="nw-grid-collapse">
            <div class="nw-grid-collapse__inner group__body">
              <section
                v-for="sub in plugin.subGroups"
                :key="sub.id"
                class="subgroup"
                :class="{ 'is-open': subGroupOpen(plugin.pluginId, sub.id) }"
              >
                <header class="subgroup__head">
                  <button
                    type="button"
                    class="group__toggle"
                    :aria-expanded="subGroupOpen(plugin.pluginId, sub.id)"
                    :aria-label="
                      t(
                        subGroupOpen(plugin.pluginId, sub.id)
                          ? 'mcp.tools.collapse'
                          : 'mcp.tools.expand'
                      )
                    "
                    @click="toggleSubGroup(plugin.pluginId, sub.id)"
                  >
                    <ChevronRight
                      :size="14"
                      class="group__chevron"
                      :class="{ 'is-open': subGroupOpen(plugin.pluginId, sub.id) }"
                    />
                    <span class="subgroup__name" :title="sub.description || sub.title">
                      {{ sub.title }}
                    </span>
                    <span class="group__summary" :title="t('mcp.tools.summary', sub.counts)">
                      {{ t('mcp.tools.summary', sub.counts) }}
                    </span>
                  </button>
                  <PermissionSwitch
                    class="shrink-0"
                    :value="sub.value"
                    :choices="['allow', 'ask', 'deny']"
                    :disabled="sub.tools.length === 0"
                    @change="(p) => setBatch(sub.tools, p)"
                  />
                </header>
                <Transition name="nw-collapse" v-bind="collapseTransition">
                  <div v-if="subGroupOpen(plugin.pluginId, sub.id)" class="group__body">
                    <ul class="tools">
                      <McpToolRow
                        v-for="(tool, i) in sub.tools"
                        :key="tool.name"
                        :tool="tool"
                        :title="toolTitle(tool)"
                        :description="toolDesc(tool)"
                        :index="i"
                        indented
                        @change="(p) => emit('setPermission', [tool.name], p)"
                      />
                    </ul>
                  </div>
                </Transition>
              </section>
            </div>
          </div>
        </Transition>
      </section>
    </div>
  </section>
</template>

<style scoped>
.plugin-sec {
  display: grid;
  gap: var(--nw-sp-3);
  margin-top: var(--nw-sp-2);
  padding-top: var(--nw-sp-3);
  border-top: 1px solid var(--nw-border);
}
.plugin-sec__head,
.plugin-sec__banner,
.group__head,
.subgroup__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-2) var(--nw-sp-3);
  min-width: 0;
}
.plugin-sec__head,
.plugin-sec__banner {
  flex-wrap: wrap;
}
.plugin-sec__title-wrap,
.plugin-sec__actions {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}
.plugin-sec__actions,
.shrink-0 {
  flex: none;
}
.plugin-sec__title {
  flex: none;
  font-size: var(--nw-fs-sm);
  font-weight: 600;
  color: var(--nw-text);
}
.plugin-sec__summary,
.group__summary {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}
.plugin-sec__empty {
  padding: var(--nw-sp-3);
  border: 1px dashed var(--nw-border);
  border-radius: var(--nw-radius-md);
  text-align: center;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}
.groups {
  display: grid;
  gap: 10px;
}
.group {
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: color-mix(in srgb, var(--nw-bg-strong) 24%, var(--nw-bg-raised));
  overflow: hidden;
  transition:
    border-color var(--nw-dur) var(--nw-ease),
    background-color var(--nw-dur) var(--nw-ease);
}
.group.is-open {
  border-color: var(--nw-border-strong);
  background: var(--nw-bg-raised);
}
.group__head {
  padding: 10px var(--nw-sp-4);
  transition: background-color var(--nw-dur-fast) var(--nw-ease);
}
.subgroup__head {
  padding: 8px var(--nw-sp-4) 8px var(--nw-sp-6);
  transition: background-color var(--nw-dur-fast) var(--nw-ease);
}
.group__head:hover,
.subgroup__head:hover {
  background: color-mix(in srgb, var(--nw-bg-strong) 46%, transparent);
}
.group__toggle {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--nw-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.group__chevron {
  flex: none;
  color: var(--nw-text-3);
  transition:
    transform var(--nw-dur) var(--nw-ease),
    color var(--nw-dur-fast) var(--nw-ease);
}
.group__chevron.is-open {
  transform: rotate(90deg);
  color: var(--nw-text);
}
.group__name,
.subgroup__name {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.subgroup__name {
  font-size: var(--nw-fs-sm);
  font-weight: 500;
  color: var(--nw-text-2);
}
.group__body {
  display: grid;
  border-top: 1px solid var(--nw-border);
}
.subgroup {
  border-top: 1px solid var(--nw-border);
  background: color-mix(in srgb, var(--nw-bg-sunken) 24%, var(--nw-bg-raised));
}
.subgroup:first-child {
  border-top: 0;
}
.subgroup.is-open {
  background: var(--nw-bg-raised);
}
.tools {
  display: grid;
  margin: 0;
  padding: var(--nw-sp-1) var(--nw-sp-4) var(--nw-sp-3);
  list-style: none;
}
</style>
