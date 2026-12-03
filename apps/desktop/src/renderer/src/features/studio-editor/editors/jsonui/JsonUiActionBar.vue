<script setup lang="ts">
/** JSON UI 顶部动作栏：撤销重做、真实设备分辨率与 GUI 标度修正、长文本滚动下拉、缩放与保存。 */
import { computed, h } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NSelect, NTooltip, type SelectOption } from 'naive-ui'
import {
  Anchor,
  Crop,
  Minus,
  Plus,
  Redo2,
  RefreshCw,
  Save,
  Smartphone,
  Undo2
} from 'lucide-vue-next'
import type { JsonUiSceneView } from '../../../../../../shared/dto/studio-editor'
import MarqueeText from '../../../../components/base/MarqueeText.vue'
import {
  DEVICE_VIEWPORT_PRESETS,
  GUI_SCALE_MODIFIERS,
  type ComputedUiViewport,
  type GuiScaleModifier,
  type ViewportPreset
} from './canvas'

const props = defineProps<{
  readonly scene: JsonUiSceneView | null
  readonly viewport: ViewportPreset
  readonly guiScaleModifier: GuiScaleModifier
  readonly uiViewport: ComputedUiViewport
  readonly phoneBezel: boolean
  readonly selectedRef: string
  readonly scenario: string
  readonly userZoom: number
  readonly showAnchors: boolean
  readonly captureMode?: boolean
}>()

const emit = defineEmits<{
  'update:viewport': [value: ViewportPreset]
  'update:guiScaleModifier': [value: GuiScaleModifier]
  'update:phoneBezel': [value: boolean]
  'update:selectedRef': [value: string]
  'update:scenario': [value: string]
  'update:showAnchors': [value: boolean]
  'update:captureMode': [value: boolean]
  undo: []
  redo: []
  save: []
  reload: []
  stepZoom: [delta: number]
  resetZoom: []
}>()

const { t } = useI18n()

const viewportOptions = computed(() =>
  DEVICE_VIEWPORT_PRESETS.map((p) => ({ label: t(p.labelKey), value: p.id }))
)

const guiScaleOptions = computed(() =>
  GUI_SCALE_MODIFIERS.map((mod) => ({
    label: t('studioEditor.toolbar.guiScale', { mod: mod > 0 ? `+${mod}` : String(mod) }),
    value: mod
  }))
)

const refOptions = computed(() => (props.scene?.refs ?? []).map((r) => ({ label: r, value: r })))

const scenarioOptions = computed(() => [
  { label: t('studioEditor.toolbar.defaultScenario'), value: '' },
  ...(props.scene?.scenarios ?? []).map((s) => ({ label: s, value: s }))
])

const zoomText = computed(() => `${Math.round(props.userZoom * 100)}%`)

function renderMarqueeLabel(option: SelectOption) {
  const text = String(option.label ?? '')
  return h(MarqueeText, { text, title: text })
}
</script>

<template>
  <div class="actionbar">
    <NButton
      size="small"
      quaternary
      class="actionbar__icon-btn"
      :disabled="!scene?.canUndo"
      :aria-label="t('studioEditor.toolbar.undo')"
      @click="emit('undo')"
    >
      <template #icon><Undo2 :size="14" /></template>
    </NButton>
    <NButton
      size="small"
      quaternary
      class="actionbar__icon-btn"
      :disabled="!scene?.canRedo"
      :aria-label="t('studioEditor.toolbar.redo')"
      @click="emit('redo')"
    >
      <template #icon><Redo2 :size="14" /></template>
    </NButton>

    <span class="actionbar__sep" />

    <NSelect
      size="small"
      class="actionbar__viewport"
      :consistent-menu-width="false"
      :render-label="renderMarqueeLabel"
      :value="viewport"
      :options="viewportOptions"
      @update:value="(v) => emit('update:viewport', v as ViewportPreset)"
    />

    <NTooltip>
      <template #trigger>
        <NSelect
          size="small"
          class="actionbar__scale"
          :consistent-menu-width="false"
          :value="guiScaleModifier"
          :options="guiScaleOptions"
          @update:value="(v) => emit('update:guiScaleModifier', Number(v) as GuiScaleModifier)"
        />
      </template>
      {{ t('studioEditor.toolbar.guiScaleTip') }}
    </NTooltip>

    <NTooltip v-if="uiViewport.preset.isMobile">
      <template #trigger>
        <NButton
          size="small"
          :type="phoneBezel ? 'primary' : 'default'"
          :secondary="phoneBezel"
          :quaternary="!phoneBezel"
          @click="emit('update:phoneBezel', !phoneBezel)"
        >
          <template #icon><Smartphone :size="13" /></template>
          {{ t('studioEditor.toolbar.phoneBezel') }}
        </NButton>
      </template>
      {{ t('studioEditor.toolbar.phoneBezelTip') }}
    </NTooltip>

    <NSelect
      v-if="refOptions.length > 1"
      size="small"
      class="actionbar__ref"
      :consistent-menu-width="false"
      :render-label="renderMarqueeLabel"
      :value="selectedRef"
      :options="refOptions"
      @update:value="(v) => emit('update:selectedRef', String(v))"
    />

    <NSelect
      v-if="scenarioOptions.length > 1"
      size="small"
      class="actionbar__select"
      :consistent-menu-width="false"
      :render-label="renderMarqueeLabel"
      :value="scenario"
      :options="scenarioOptions"
      @update:value="(v) => emit('update:scenario', String(v))"
    />

    <NButton
      size="small"
      :type="showAnchors ? 'primary' : 'default'"
      :secondary="showAnchors"
      :quaternary="!showAnchors"
      @click="emit('update:showAnchors', !showAnchors)"
    >
      <template #icon><Anchor :size="13" /></template>
      {{ t('studioEditor.toolbar.anchors') }}
    </NButton>

    <NTooltip>
      <template #trigger>
        <NButton
          size="small"
          :type="captureMode ? 'primary' : 'default'"
          :secondary="captureMode"
          :quaternary="!captureMode"
          @click="emit('update:captureMode', !captureMode)"
        >
          <template #icon><Crop :size="13" /></template>
          {{ t('studioEditor.agentChat.captureRegionShort') }}
        </NButton>
      </template>
      {{ t('studioEditor.agentChat.captureRegionTip') }}
    </NTooltip>

    <span class="actionbar__sep" />

    <NTooltip>
      <template #trigger>
        <NButton
          size="small"
          quaternary
          class="actionbar__icon-btn"
          :aria-label="t('studioEditor.toolbar.zoomOut')"
          @click="emit('stepZoom', -0.25)"
        >
          <template #icon><Minus :size="13" /></template>
        </NButton>
      </template>
      {{ t('studioEditor.toolbar.zoomOut') }}
    </NTooltip>

    <NTooltip>
      <template #trigger>
        <button type="button" class="actionbar__zoom" @click="emit('resetZoom')">
          {{ zoomText }}
        </button>
      </template>
      {{ t('studioEditor.toolbar.resetZoom') }}
    </NTooltip>

    <NTooltip>
      <template #trigger>
        <NButton
          size="small"
          quaternary
          class="actionbar__icon-btn"
          :aria-label="t('studioEditor.toolbar.zoomIn')"
          @click="emit('stepZoom', 0.25)"
        >
          <template #icon><Plus :size="13" /></template>
        </NButton>
      </template>
      {{ t('studioEditor.toolbar.zoomIn') }}
    </NTooltip>

    <div class="actionbar__spacer" />

    <NButton
      v-if="scene?.externalChanged"
      size="small"
      type="warning"
      secondary
      @click="emit('reload')"
    >
      <template #icon><RefreshCw :size="13" /></template>
      {{ t('studioEditor.toolbar.externalChanged') }}
    </NButton>

    <NButton
      size="small"
      :type="scene?.dirty ? 'primary' : 'default'"
      :disabled="!scene?.dirty"
      @click="emit('save')"
    >
      <template #icon><Save :size="13" /></template>
      {{ t('studioEditor.toolbar.save') }}
    </NButton>
  </div>
</template>

<style scoped>
.actionbar {
  height: 42px;
  padding: 0 var(--nw-sp-3);
  background: var(--nw-bg-panel);
  border-bottom: 1px solid var(--nw-border);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  overflow-x: auto;
}

.actionbar__icon-btn {
  width: 28px;
  height: 28px;
  padding: 0;
  flex-shrink: 0;
}

.actionbar__sep {
  width: 1px;
  height: 18px;
  background: var(--nw-border);
  flex-shrink: 0;
}

.actionbar__viewport {
  width: 210px;
  flex-shrink: 0;
}

.actionbar__scale {
  width: 96px;
  flex-shrink: 0;
}

.actionbar__select {
  width: 152px;
  flex-shrink: 0;
}

.actionbar__ref {
  width: 210px;
  flex-shrink: 0;
}

.actionbar__zoom {
  min-width: 48px;
  height: 28px;
  padding: 0 8px;
  border: none;
  border-radius: var(--nw-radius-sm);
  background: transparent;
  color: var(--nw-text-2);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color var(--nw-dur-fast) var(--nw-ease),
    color var(--nw-dur-fast) var(--nw-ease);
}

.actionbar__zoom:hover {
  background: var(--nw-bg-raised);
  color: var(--nw-text);
}

.actionbar__spacer {
  flex: 1;
  min-width: 12px;
}
</style>
