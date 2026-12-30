<script setup lang="ts">
/** 工具与权限：上方按 8 个内置分组列出工作台工具，下方独立挂载按插件与显式子分组隔离的插件 MCP 专区。 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { NAlert, NButton, NCard, NSwitch, NTag } from 'naive-ui'
import type { McpExposureMode, McpPermission, McpToolView } from '../../../../../shared/dto/mcp'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import CardTitle from '../../../components/base/CardTitle.vue'
import FilterChip from '../../../components/base/FilterChip.vue'
import SearchInput from '../../../components/base/SearchInput.vue'
import { pluginsApi } from '../../../domains/plugins'
import { collapseTransition } from '../../../lib/collapse-transition'
import { usePluginsStore } from '../../../stores/plugins.store'
import { useMcpTools } from '../composables/use-mcp'
import {
  BUILTIN_MCP_TOOL_GROUPS,
  buildMcpToolGroups,
  buildPluginMcpSections,
  collectPluginToolMeta,
  type BuiltinMcpToolGroup
} from './mcp-tools-groups'
import McpPluginToolsSection from './McpPluginToolsSection.vue'
import McpToolRow from './McpToolRow.vue'
import McpUnrestrictedDialog from './McpUnrestrictedDialog.vue'
import PermissionSwitch from './PermissionSwitch.vue'

const props = defineProps<{
  unrestricted: boolean
  exposureMode: McpExposureMode
  busy: boolean
}>()
const emit = defineEmits<{
  toggleUnrestricted: [value: boolean]
  switchCompact: []
}>()

const { t, te } = useI18n()
const searchHints = computed(() => [
  t('mcp.tools.searchHints.name'),
  t('mcp.tools.searchHints.desc'),
  t('mcp.tools.searchHints.group')
])
const mcp = useMcpTools()
const pluginsStore = usePluginsStore()
pluginsStore.start()
const showConfirm = ref(false)
const searchQuery = ref('')
const enabledOnly = ref(false)

const pluginToolMetaByName = computed(() =>
  collectPluginToolMeta(pluginsStore.enabledPlugins, pluginsStore.detailsById)
)

function toolTitle(tool: McpToolView): string {
  const key = `mcp.toolNames.${tool.name}.title`
  if (te(key)) return t(key)
  return tool.title || pluginToolMetaByName.value.get(tool.name)?.title || tool.name
}

function toolDesc(tool: McpToolView): string {
  const key = `mcp.toolNames.${tool.name}.desc`
  if (te(key)) return t(key)
  return tool.description || pluginToolMetaByName.value.get(tool.name)?.description || ''
}

/** 收起的内置分组；默认全部收起，分组标题行已经显示数量与整组开关。 */
const collapsed = reactive(new Set<BuiltinMcpToolGroup>(BUILTIN_MCP_TOOL_GROUPS))

function onSwitchUnrestricted(next: boolean): void {
  if (next) showConfirm.value = true
  else emit('toggleUnrestricted', false)
}

function confirmUnrestricted(): void {
  showConfirm.value = false
  emit('toggleUnrestricted', true)
}

watch(
  () => props.unrestricted,
  () => void mcp.load()
)

const isSearching = computed(() => searchQuery.value.trim().length > 0)

const groups = computed(() =>
  buildMcpToolGroups({
    allTools: mcp.tools.value ?? [],
    query: searchQuery.value,
    enabledOnly: enabledOnly.value,
    groupLabel: (group) => t(`mcp.groups.${group}`),
    toolTitle,
    toolDesc
  })
)

const builtinTools = computed(() =>
  (mcp.tools.value ?? []).filter((tool) => tool.group !== 'plugins')
)

const builtinEnabledNames = computed(() =>
  builtinTools.value.filter((tool) => tool.permission !== 'deny').map((tool) => tool.name)
)

const pluginSections = computed(() =>
  buildPluginMcpSections({
    allTools: mcp.tools.value ?? [],
    query: searchQuery.value,
    enabledOnly: enabledOnly.value,
    exposureMode: props.exposureMode,
    ungroupedLabel: t('mcp.pluginsSection.ungrouped'),
    pluginMeta: pluginToolMetaByName.value,
    toolTitle,
    toolDesc
  })
)

const totalEnabledCount = computed(
  () => builtinEnabledNames.value.length + pluginSections.value.totalEnabledCount
)

const hasNoSearchMatches = computed(
  () => isSearching.value && groups.value.length === 0 && pluginSections.value.plugins.length === 0
)

const showBuiltinSection = computed(() => !isSearching.value || groups.value.length > 0)

const showPluginSection = computed(
  () => !isSearching.value || pluginSections.value.plugins.length > 0
)

function denyAllBuiltin(): void {
  if (builtinEnabledNames.value.length > 0) {
    void mcp.setPermission(builtinEnabledNames.value, 'deny')
  }
}

function isExpanded(group: BuiltinMcpToolGroup): boolean {
  return isSearching.value || !collapsed.has(group)
}

function setGroup(tools: readonly McpToolView[], permission: McpPermission): void {
  const names = tools.filter((tool) => tool.choices.includes(permission)).map((tool) => tool.name)
  if (names.length) void mcp.setPermission(names, permission)
}

function toggle(group: BuiltinMcpToolGroup): void {
  if (collapsed.has(group)) collapsed.delete(group)
  else collapsed.add(group)
}

const unsubPlugins = pluginsApi.onChanged(() => void mcp.load())
onBeforeUnmount(unsubPlugins)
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
      <div class="body">
        <div class="unrestricted" :class="{ 'is-active': props.unrestricted }">
          <div class="unrestricted__text">
            <div class="unrestricted__title">
              <span>{{ t('mcp.unrestricted.title') }}</span>
              <NTag v-if="props.unrestricted" size="tiny" :bordered="false" type="error">
                {{ t('mcp.unrestricted.activeTag') }}
              </NTag>
            </div>
            <div class="unrestricted__desc">{{ t('mcp.unrestricted.desc') }}</div>
          </div>
          <NSwitch
            :value="props.unrestricted"
            :disabled="props.busy"
            @update:value="onSwitchUnrestricted"
          />
        </div>
        <NAlert v-if="props.unrestricted" type="warning" :bordered="false">
          {{ t('mcp.unrestricted.banner') }}
        </NAlert>
        <div class="filter-bar">
          <SearchInput
            v-model:value="searchQuery"
            class="filter-bar__search"
            size="small"
            :placeholder="t('mcp.tools.searchPlaceholder')"
            :placeholders="searchHints"
          />
          <FilterChip
            :label="t('mcp.tools.enabledOnly')"
            :count="totalEnabledCount"
            :active="enabledOnly"
            @select="enabledOnly = !enabledOnly"
          />
        </div>
        <div v-if="hasNoSearchMatches" class="empty-search">
          {{ t('mcp.tools.searchEmpty') }}
        </div>
        <section v-if="showBuiltinSection" class="builtin-sec">
          <header class="builtin-sec__head">
            <div class="builtin-sec__title-wrap">
              <span class="builtin-sec__title">{{ t('mcp.tools.builtinSectionTitle') }}</span>
              <span class="builtin-sec__summary">
                {{
                  t('mcp.tools.builtinSummary', {
                    total: builtinTools.length,
                    enabled: builtinEnabledNames.length
                  })
                }}
              </span>
            </div>
            <NButton
              size="tiny"
              quaternary
              :disabled="builtinEnabledNames.length === 0"
              @click="denyAllBuiltin"
            >
              {{ t('mcp.tools.denyAll') }}
            </NButton>
          </header>
          <div v-if="groups.length === 0 && enabledOnly && !isSearching" class="builtin-sec__empty">
            {{ t('mcp.tools.emptyEnabled') }}
          </div>
          <div v-else class="groups">
            <section
              v-for="g in groups"
              :key="g.group"
              class="group"
              :class="{ 'is-open': isExpanded(g.group) }"
            >
              <header class="group__head">
                <button
                  type="button"
                  class="group__toggle"
                  :aria-expanded="isExpanded(g.group)"
                  :aria-label="t(isExpanded(g.group) ? 'mcp.tools.collapse' : 'mcp.tools.expand')"
                  @click="toggle(g.group)"
                >
                  <ChevronRight
                    :size="16"
                    class="group__chevron"
                    :class="{ 'is-open': isExpanded(g.group) }"
                  />
                  <span class="group__name">{{ t(`mcp.groups.${g.group}`) }}</span>
                  <span class="group__summary">{{ t('mcp.tools.summary', g.counts) }}</span>
                </button>
                <PermissionSwitch
                  class="group__switch"
                  :value="g.value"
                  :choices="['allow', 'ask', 'deny']"
                  :disabled="g.tools.length === 0"
                  @change="(p) => setGroup(g.tools, p)"
                />
              </header>
              <Transition name="nw-collapse" v-bind="collapseTransition">
                <div v-if="isExpanded(g.group)" class="group__body">
                  <ul v-if="g.tools.length > 0" class="tools">
                    <McpToolRow
                      v-for="(tool, i) in g.tools"
                      :key="tool.name"
                      :tool="tool"
                      :title="toolTitle(tool)"
                      :description="toolDesc(tool)"
                      :index="i"
                      @change="(p) => void mcp.setPermission([tool.name], p)"
                    />
                  </ul>
                </div>
              </Transition>
            </section>
          </div>
        </section>
        <McpPluginToolsSection
          v-if="showPluginSection"
          :result="pluginSections"
          :is-searching="isSearching"
          :enabled-only="enabledOnly"
          :tool-title="toolTitle"
          :tool-desc="toolDesc"
          @set-permission="(names, p) => void mcp.setPermission(names, p)"
          @switch-compact="emit('switchCompact')"
        />
      </div>
    </AsyncReveal>
    <McpUnrestrictedDialog
      :show="showConfirm"
      :busy="props.busy"
      @close="showConfirm = false"
      @confirm="confirmUnrestricted"
    />
  </NCard>
</template>

<style scoped>
.body {
  display: grid;
  gap: var(--nw-sp-3);
}

.unrestricted {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-3) var(--nw-sp-4);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: color-mix(in srgb, var(--nw-bg-strong) 24%, var(--nw-bg-raised));
}

.unrestricted.is-active {
  border-color: color-mix(in srgb, var(--nw-error) 55%, var(--nw-border));
}

.unrestricted__text {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.unrestricted__title {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  font-weight: 600;
}

.unrestricted__desc {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.filter-bar__search {
  flex: 1 1 auto;
  min-width: 0;
}

.builtin-sec {
  display: grid;
  gap: var(--nw-sp-2);
}

.builtin-sec__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-2) var(--nw-sp-3);
  min-width: 0;
}

.builtin-sec__title-wrap {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.builtin-sec__title {
  flex: none;
  font-size: var(--nw-fs-sm);
  font-weight: 600;
  color: var(--nw-text);
}

.builtin-sec__summary {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.builtin-sec__empty {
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

.empty-search {
  padding: var(--nw-sp-3);
  text-align: center;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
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
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  min-width: 0;
  padding: 10px var(--nw-sp-4);
  transition: background-color var(--nw-dur-fast) var(--nw-ease);
}

.group__head:hover {
  background: color-mix(in srgb, var(--nw-bg-strong) 46%, transparent);
}

.group__toggle {
  flex: 1;
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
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

.group__name {
  flex: none;
  font-weight: 600;
  white-space: nowrap;
}

.group__summary {
  overflow: hidden;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.group__switch {
  flex: none;
}

.group__body {
  display: grid;
  border-top: 1px solid var(--nw-border);
}

.tools {
  display: grid;
  margin: 0;
  padding: var(--nw-sp-1) var(--nw-sp-4) var(--nw-sp-3);
  list-style: none;
}
</style>
