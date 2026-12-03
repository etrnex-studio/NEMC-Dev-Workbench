<script setup lang="ts">
/** 原生控件库面板：按「画布和面板 / 通用 / 容器」三组展示 19 种基岩版与网易版控件，支持点击或拖拽投放。 */
import { computed, ref, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { NInput } from 'naive-ui'
import {
  Blend,
  Box,
  ChevronRight,
  CircleDot,
  Frame,
  Gauge,
  Grid3x3,
  Image,
  LayoutPanelTop,
  Layers,
  List,
  MousePointerClick,
  SlidersHorizontal,
  Square,
  SquareMousePointer,
  TextCursorInput,
  ToggleLeft,
  Type,
  User,
  UserCheck
} from 'lucide-vue-next'
import type { JsonUiControlKind } from '../../../../../../../shared/dto/studio-editor'
import { NTooltip } from 'naive-ui'
import MarqueeText from '../../../../../components/base/MarqueeText.vue'
import { CONTROL_DRAG_MIME } from '../jsonui-shortcuts'

interface PaletteItem {
  readonly kind: JsonUiControlKind
  readonly labelKey: string
  readonly icon: Component
}

interface PaletteGroup {
  readonly id: 'canvas' | 'common' | 'container'
  readonly titleKey: string
  readonly items: readonly PaletteItem[]
}

const GROUPS: readonly PaletteGroup[] = [
  {
    id: 'canvas',
    titleKey: 'studioEditor.palette.groupCanvas',
    items: [
      { kind: 'screen', labelKey: 'studioEditor.tree.controls.screen', icon: Frame },
      {
        kind: 'base_screen',
        labelKey: 'studioEditor.tree.controls.base_screen',
        icon: LayoutPanelTop
      },
      { kind: 'panel', labelKey: 'studioEditor.tree.controls.panel', icon: Square },
      { kind: 'stack_panel', labelKey: 'studioEditor.tree.controls.stack_panel', icon: Layers },
      {
        kind: 'input_panel',
        labelKey: 'studioEditor.tree.controls.input_panel',
        icon: SquareMousePointer
      }
    ]
  },
  {
    id: 'common',
    titleKey: 'studioEditor.palette.groupCommon',
    items: [
      { kind: 'button', labelKey: 'studioEditor.tree.controls.button', icon: MousePointerClick },
      { kind: 'image', labelKey: 'studioEditor.tree.controls.image', icon: Image },
      { kind: 'label', labelKey: 'studioEditor.tree.controls.label', icon: Type },
      { kind: 'edit_box', labelKey: 'studioEditor.tree.controls.edit_box', icon: TextCursorInput },
      { kind: 'slider', labelKey: 'studioEditor.tree.controls.slider', icon: SlidersHorizontal },
      { kind: 'toggle', labelKey: 'studioEditor.tree.controls.toggle', icon: ToggleLeft },
      { kind: 'paper_doll', labelKey: 'studioEditor.tree.controls.paper_doll', icon: User },
      {
        kind: 'netease_paper_doll',
        labelKey: 'studioEditor.tree.controls.netease_paper_doll',
        icon: UserCheck
      },
      { kind: 'item_renderer', labelKey: 'studioEditor.tree.controls.item_renderer', icon: Box },
      { kind: 'gradient', labelKey: 'studioEditor.tree.controls.gradient', icon: Blend },
      { kind: 'progress_bar', labelKey: 'studioEditor.tree.controls.progress_bar', icon: Gauge }
    ]
  },
  {
    id: 'container',
    titleKey: 'studioEditor.palette.groupContainer',
    items: [
      { kind: 'scroll_view', labelKey: 'studioEditor.tree.controls.scroll_view', icon: List },
      { kind: 'grid', labelKey: 'studioEditor.tree.controls.grid', icon: Grid3x3 },
      {
        kind: 'selection_wheel',
        labelKey: 'studioEditor.tree.controls.selection_wheel',
        icon: CircleDot
      }
    ]
  }
]

const props = defineProps<{
  readonly targetPath: string
  readonly hasScreen: boolean
}>()
const emit = defineEmits<{ addControl: [controlType: JsonUiControlKind] }>()

const { t } = useI18n()
const query = ref('')
const collapsed = ref<Record<string, boolean>>({})

const visibleGroups = computed(() => {
  const q = query.value.trim().toLowerCase()
  return GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((it) => {
      if (!q) return true
      return t(it.labelKey).toLowerCase().includes(q) || it.kind.includes(q)
    })
  })).filter((g) => g.items.length > 0)
})

function isScreenKind(kind: JsonUiControlKind): boolean {
  return kind === 'screen' || kind === 'base_screen'
}

function isTileDisabled(kind: JsonUiControlKind): boolean {
  if (isScreenKind(kind)) return props.hasScreen
  return !props.targetPath
}

function tileTooltip(kind: JsonUiControlKind): string {
  if (isScreenKind(kind) && props.hasScreen) return t('studioEditor.palette.screenExistsTip')
  return kind
}

function toggleGroup(id: string): void {
  collapsed.value = { ...collapsed.value, [id]: !collapsed.value[id] }
}

function onDragStart(kind: JsonUiControlKind, e: DragEvent): void {
  if (isScreenKind(kind) && props.hasScreen) return
  e.dataTransfer?.setData(CONTROL_DRAG_MIME, kind)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
}
</script>

<template>
  <div class="palette">
    <div class="palette__bar">
      <NInput
        v-model:value="query"
        size="small"
        clearable
        :placeholder="t('studioEditor.palette.search')"
      />
    </div>

    <div class="palette__scroll">
      <div v-for="group in visibleGroups" :key="group.id" class="pgroup">
        <button
          type="button"
          class="pgroup__head"
          :class="{ 'pgroup__head--open': !collapsed[group.id] }"
          @click="toggleGroup(group.id)"
        >
          <ChevronRight :size="12" class="pgroup__chev" />
          <span>{{ t(group.titleKey) }}</span>
        </button>

        <Transition name="nw-grid-collapse">
          <div v-if="!collapsed[group.id]" class="nw-grid-collapse">
            <div class="nw-grid-collapse__inner">
              <div class="pgroup__grid">
                <NTooltip v-for="item in group.items" :key="item.kind" placement="top" :delay="400">
                  <template #trigger>
                    <button
                      type="button"
                      class="tile"
                      :disabled="isTileDisabled(item.kind)"
                      :draggable="!(isScreenKind(item.kind) && hasScreen)"
                      @click="emit('addControl', item.kind)"
                      @dragstart="(e) => onDragStart(item.kind, e)"
                    >
                      <component :is="item.icon" :size="18" class="tile__icon" />
                      <MarqueeText class="tile__label" :text="t(item.labelKey)" />
                    </button>
                  </template>
                  {{ tileTooltip(item.kind) }}
                </NTooltip>
              </div>
            </div>
          </div>
        </Transition>
      </div>
    </div>

    <p class="palette__hint">
      {{
        targetPath && targetPath !== '/'
          ? t('studioEditor.palette.hint', { path: targetPath })
          : t('studioEditor.palette.hintRoot')
      }}
    </p>
  </div>
</template>

<style scoped>
.palette {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--nw-bg-panel);
}
.palette__bar {
  padding: 8px 10px;
  border-bottom: 1px solid var(--nw-border);
  flex-shrink: 0;
}
.palette__scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pgroup {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pgroup__head {
  height: 26px;
  padding: 0 4px;
  border: none;
  background: transparent;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-xs);
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  text-align: left;
  transition: color var(--nw-dur-fast) var(--nw-ease);
}
.pgroup__head:hover {
  color: var(--nw-text);
}
.pgroup__chev {
  transition: transform var(--nw-dur-fast) var(--nw-ease-out);
}
.pgroup__head--open .pgroup__chev {
  transform: rotate(90deg);
}
.pgroup__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(78px, 1fr));
  gap: 6px;
}
.tile {
  padding: 10px 6px;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-raised);
  color: var(--nw-text);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 0;
  cursor: pointer;
  transition:
    border-color var(--nw-dur-fast) var(--nw-ease),
    background-color var(--nw-dur-fast) var(--nw-ease),
    transform var(--nw-dur-fast) var(--nw-ease);
}
.tile:hover:not(:disabled) {
  border-color: var(--nw-primary);
  background: color-mix(in srgb, var(--nw-primary) 10%, var(--nw-bg-raised));
  transform: translateY(-1px);
}
.tile:active:not(:disabled) {
  transform: scale(0.97);
}
.tile:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.tile__icon {
  color: var(--nw-primary);
  flex-shrink: 0;
}
.tile__label {
  width: 100%;
  font-size: var(--nw-fs-xs);
  line-height: 1.3;
  text-align: center;
}
.palette__hint {
  margin: 0;
  padding: 7px 10px;
  border-top: 1px solid var(--nw-border);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex-shrink: 0;
}
</style>
