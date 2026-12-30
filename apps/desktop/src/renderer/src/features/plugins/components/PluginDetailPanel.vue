<script setup lang="ts">
/** 插件详情与嵌入式宿主面板：无套娃统一表面、单行头栏操作、页签集成视图切换。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PluginPermission } from '@workbench/plugin-contract'
import { RefreshCw, RotateCcw, Trash2 } from 'lucide-vue-next'
import { NButton, NSwitch, NTab, NTabs, NTag, NTooltip } from 'naive-ui'
import type { PluginDetail } from '../../../../../shared/dto/plugins'
import EmptyState from '../../../components/base/EmptyState.vue'
import LogTail from '../../../components/base/LogTail.vue'
import MarqueeText from '../../../components/base/MarqueeText.vue'
import StatusDot from '../../../components/base/StatusDot.vue'
import PluginIcon from '../../../components/domain/PluginIcon.vue'
import { PluginViewHost } from '../../../domains/plugins'
import { stateDotPulse, stateDotTone, stateTagTone } from '../composables/plugins-badges'
import PluginDetailAlerts from './PluginDetailAlerts.vue'
import PluginDetailOverview from './PluginDetailOverview.vue'
import PluginUninstallDialog from './PluginUninstallDialog.vue'

const props = defineProps<{
  detail: PluginDetail
  selectedViewId: string | null
  logs: readonly string[]
  busy: boolean
}>()

const emit = defineEmits<{
  toggle: [enabled: boolean]
  reload: []
  rollback: []
  uninstall: [removeData: boolean]
  runCommand: [commandId: string]
  updatePermissions: [grantedPermissions: readonly PluginPermission[]]
  openWindow: [viewId: string]
  selectView: [viewId: string]
  clearLogs: []
}>()

const { t } = useI18n()
const detailTab = ref<'panel' | 'overview' | 'logs'>('overview')
const uninstallOpen = ref(false)

const hubViews = computed(() =>
  props.detail.views.filter((v) => v.slot === 'plugins-hub' || v.slot === 'tool-window')
)

const activeView = computed(() => {
  if (hubViews.value.length === 0) return null
  if (props.selectedViewId) {
    const matched = hubViews.value.find((v) => v.id === props.selectedViewId)
    if (matched) return matched
  }
  return hubViews.value[0] ?? null
})

const sourceLabel = computed(() =>
  props.detail.sourceKind === 'dev-dir'
    ? t('plugins.sourceKind.devDir')
    : t(`plugins.trust.${props.detail.trustLevel}`)
)

const isAlertState = computed(
  () =>
    props.detail.state === 'faulted' ||
    props.detail.state === 'invalid' ||
    props.detail.state === 'incompatible'
)

watch(
  () => [props.detail.id, props.selectedViewId, hubViews.value.length] as const,
  ([, viewId, count]) => {
    if (viewId || count > 0) detailTab.value = 'panel'
    else detailTab.value = 'overview'
  },
  { immediate: true }
)

function confirmUninstall(removeData: boolean): void {
  uninstallOpen.value = false
  emit('uninstall', removeData)
}
</script>

<template>
  <section class="detail-surface">
    <header class="detail-head">
      <div class="detail-head__left">
        <PluginIcon
          :plugin-id="detail.id"
          :name="detail.name"
          :icon="detail.icon"
          :size="44"
          :radius="10"
        />
        <div class="detail-head__meta">
          <div class="detail-head__title">
            <MarqueeText :text="detail.name" class="detail-head__name" />
            <component
              :is="isAlertState ? NTag : 'span'"
              v-bind="
                isAlertState
                  ? { size: 'small', bordered: false, type: stateTagTone(detail.state) }
                  : { class: 'detail-state-plain' }
              "
            >
              <span class="detail-state-tag">
                <StatusDot
                  :tone="stateDotTone(detail.state)"
                  :pulse="stateDotPulse(detail.state)"
                  :size="6"
                />
                {{ t(`plugins.states.${detail.state}`) }}
              </span>
            </component>
          </div>
          <div class="detail-head__sub">
            <MarqueeText :text="detail.id" class="detail-head__id" />
            <span>·</span>
            <span>{{ `v${detail.version}` }}</span>
            <template v-if="detail.author">
              <span>·</span>
              <span>{{ detail.author }}</span>
            </template>
            <span>·</span>
            <span>{{ sourceLabel }}</span>
          </div>
          <p v-if="detail.description" class="detail-head__desc">{{ detail.description }}</p>
        </div>
      </div>

      <div class="detail-head__actions">
        <NSwitch
          size="small"
          :value="detail.enabled"
          :disabled="busy || detail.state === 'invalid' || detail.state === 'incompatible'"
          @update:value="(v: boolean) => emit('toggle', v)"
        />
        <NTooltip v-if="detail.enabled">
          <template #trigger>
            <NButton
              size="small"
              quaternary
              :loading="busy"
              :aria-label="t('plugins.actions.reload')"
              @click="emit('reload')"
            >
              <template #icon><RefreshCw :size="15" /></template>
            </NButton>
          </template>
          {{ t('plugins.actions.reload') }}
        </NTooltip>
        <NTooltip v-if="detail.previousVersion">
          <template #trigger>
            <NButton
              size="small"
              quaternary
              :loading="busy"
              :aria-label="t('plugins.actions.rollback')"
              @click="emit('rollback')"
            >
              <template #icon><RotateCcw :size="15" /></template>
            </NButton>
          </template>
          {{ t('plugins.actions.rollback') }}
        </NTooltip>
        <NTooltip>
          <template #trigger>
            <NButton
              size="small"
              quaternary
              type="error"
              :disabled="busy"
              :aria-label="t('plugins.actions.uninstall')"
              @click="uninstallOpen = true"
            >
              <template #icon><Trash2 :size="15" /></template>
            </NButton>
          </template>
          {{ t('plugins.actions.uninstall') }}
        </NTooltip>
      </div>
    </header>

    <PluginDetailAlerts :detail="detail" />

    <div class="detail-nav">
      <NTabs v-model:value="detailTab" type="line" size="small" class="detail-tabs">
        <NTab v-if="hubViews.length > 0" name="panel" :tab="t('plugins.detail.tabs.panel')" />
        <NTab name="overview" :tab="t('plugins.detail.tabs.overview')" />
        <NTab name="logs" :tab="t('plugins.detail.tabs.logs')" />
        <template v-if="detailTab === 'panel' && hubViews.length > 1" #suffix>
          <div class="detail-view-switch" role="tablist">
            <button
              v-for="view in hubViews"
              :key="view.id"
              type="button"
              class="detail-view-pill"
              :class="{ 'is-active': activeView?.id === view.id }"
              @click="emit('selectView', view.id)"
            >
              {{ view.title }}
            </button>
          </div>
        </template>
      </NTabs>
    </div>

    <Transition name="nw-fade" mode="out-in">
      <div
        v-if="detailTab === 'panel' && hubViews.length > 0"
        key="panel"
        class="detail-panel-body"
      >
        <Transition name="nw-fade" mode="out-in">
          <div v-if="!detail.enabled" key="disabled" class="detail-empty">
            <EmptyState
              :title="t('plugins.detail.disabledPanelTitle')"
              :description="t('plugins.detail.disabledPanelDesc')"
            >
              <template #action>
                <NButton type="primary" size="small" :loading="busy" @click="emit('toggle', true)">
                  {{ t('plugins.actions.enableNow') }}
                </NButton>
              </template>
            </EmptyState>
          </div>
          <PluginViewHost
            v-else-if="activeView"
            :key="`${detail.id}:${activeView.id}`"
            :plugin-id="detail.id"
            :view-id="activeView.id"
            :plugin-name="detail.name"
            :trust-level="detail.trustLevel"
            :source-kind="detail.sourceKind"
            :show-open-window="true"
            embedded
            class="detail-host"
          />
        </Transition>
      </div>

      <div v-else-if="detailTab === 'overview'" key="overview" class="detail-tab-pad">
        <PluginDetailOverview
          :detail="detail"
          :busy="busy"
          @run-command="(cid) => emit('runCommand', cid)"
          @update-permissions="(perms) => emit('updatePermissions', perms)"
        />
      </div>

      <div v-else key="logs" class="detail-tab-pad">
        <LogTail :lines="logs" :height="320" @clear="emit('clearLogs')" />
      </div>
    </Transition>

    <PluginUninstallDialog
      :show="uninstallOpen"
      :name="detail.name"
      :busy="busy"
      @close="uninstallOpen = false"
      @confirm="confirmUninstall"
    />
  </section>
</template>

<style scoped>
.detail-surface {
  min-width: 0;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
  overflow: hidden;
}

.detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  flex-wrap: wrap;
  padding: var(--nw-sp-5);
  background: var(--nw-bg-raised);
}

.detail-head__left {
  display: flex;
  align-items: flex-start;
  gap: var(--nw-sp-3);
  min-width: 0;
  flex: 1;
}

.detail-head__meta {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 3px;
}

.detail-head__title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
  min-width: 0;
  font-size: var(--nw-fs-md);
  font-weight: 600;
}

.detail-head__name,
.detail-head__id {
  flex: 0 1 auto;
  max-width: 100%;
}

.detail-state-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.detail-state-plain {
  font-size: var(--nw-fs-xs);
  font-weight: 400;
  color: var(--nw-text-2);
}

.detail-head__sub {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  overflow-wrap: anywhere;
}

.detail-head__desc {
  margin: 3px 0 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.detail-head__actions {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
  flex: none;
}

.detail-nav {
  padding: 0 var(--nw-sp-5);
  background: transparent;
}

.detail-tabs :deep(.n-tabs-nav) {
  align-items: center;
  border-bottom: 1px solid var(--nw-border);
}

.detail-tabs :deep(.n-tabs-nav-scroll-content) {
  border-bottom: 0 !important;
}

.detail-tabs :deep(.n-tabs-nav__suffix) {
  padding: 4px 0;
}

.detail-view-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.detail-view-pill {
  border: 0;
  border-radius: calc(var(--nw-radius-md) - 2px);
  background: transparent;
  color: var(--nw-text-2);
  padding: 3px 10px;
  font: 500 var(--nw-fs-xs) var(--nw-font);
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color var(--nw-dur-fast) var(--nw-ease),
    color var(--nw-dur-fast) var(--nw-ease);
}

.detail-view-pill:hover {
  color: var(--nw-text);
}

.detail-view-pill.is-active {
  background: var(--nw-bg-raised);
  color: var(--nw-text);
  box-shadow: inset 0 0 0 1px var(--nw-border-strong);
}

.detail-panel-body {
  min-width: 0;
  background: var(--nw-bg-panel);
}

.detail-empty {
  padding: var(--nw-sp-6);
}

.detail-tab-pad {
  padding: var(--nw-sp-4) var(--nw-sp-5);
}

.detail-host {
  min-height: 360px;
}
</style>
