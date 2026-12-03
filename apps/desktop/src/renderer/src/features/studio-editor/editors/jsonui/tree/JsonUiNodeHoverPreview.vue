<script setup lang="ts">
/** 节点树悬浮预览卡：按目标节点独立渲染子树画面（含隐藏与非画布控件）并展示精简信息，离开即刻销毁。 */
import { computed, inject, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Box, EyeOff, Lock } from 'lucide-vue-next'
import type {
  JsonUiNodePreviewView,
  JsonUiSceneNode
} from '../../../../../../../shared/dto/studio-editor'
import {
  clampPopoverPosition,
  computeIsolatedPreviewLayout,
  formatTailPath,
  formatTextureTail,
  JSONUI_NODE_PREVIEW_HOST_KEY,
  paintIsolatedNodePreview,
  type AnchorBox,
  type JsonUiNodePreviewHost
} from './node-hover-card'
import type { TreeDisplayNode } from './tree-display'

const STAGE_W = 248
const STAGE_H = 136
const CARD_W = 264
const CARD_EST_H = 228

const props = defineProps<{
  readonly node: TreeDisplayNode | null
  readonly sceneNode: JsonUiSceneNode | null
  readonly anchorRect: AnchorBox | null
  readonly inline?: boolean
  readonly staticPreview?: JsonUiNodePreviewView | null
  readonly previewHost?: JsonUiNodePreviewHost | null
}>()

const { t } = useI18n()
const injectedHost = inject(JSONUI_NODE_PREVIEW_HOST_KEY, null)
const host = computed(() => props.previewHost ?? injectedHost)
const cardRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const fetchedPreview = ref<JsonUiNodePreviewView | null>(null)
const loading = ref(false)
let reqSeq = 0

const activePreview = computed(() => props.staticPreview ?? fetchedPreview.value)
const effectiveSceneNode = computed(() => activePreview.value?.sceneNode ?? props.sceneNode)

const layout = computed(() => {
  const pv = activePreview.value
  if (!pv || pv.drawOps.length === 0) return null
  return computeIsolatedPreviewLayout(pv.bounds, [STAGE_W, STAGE_H])
})

const cardPos = computed(() => {
  if (props.inline || !props.anchorRect) return null
  const estH = cardRef.value?.offsetHeight || CARD_EST_H
  return clampPopoverPosition({
    anchor: props.anchorRect,
    cardSize: [CARD_W, estH],
    viewport: [window.innerWidth || 1280, window.innerHeight || 720]
  })
})

const badgeText = computed(() => {
  const n = props.node
  if (!n) return ''
  return n.type === 'screen' && n.inheritsBaseScreen ? 'base_screen' : n.type
})

const sizeText = computed(() => {
  const sn = effectiveSceneNode.value
  return sn ? `${Math.round(sn.rect[2])} × ${Math.round(sn.rect[3])}` : ''
})

const posText = computed(() => {
  const sn = effectiveSceneNode.value
  return sn ? `${Math.round(sn.rect[0])}, ${Math.round(sn.rect[1])}` : ''
})

const layerText = computed(() =>
  effectiveSceneNode.value ? `L${effectiveSceneNode.value.layer}` : ''
)

const zoomLabel = computed(() => {
  if (!layout.value) return ''
  const z = layout.value.logicalScale
  return `${z >= 10 ? Math.round(z) : Number(z.toFixed(1))}×`
})

const stageTag = computed(() => {
  const n = props.node
  if (!n) return ''
  if (!n.visible) return t('studioEditor.tree.previewHiddenIsolated')
  if (!props.sceneNode) return t('studioEditor.tree.previewIsolated')
  return ''
})

const contentSnippet = computed(() => {
  const sn = effectiveSceneNode.value
  if (sn?.text) return `“${sn.text}”`
  if (sn?.texture) return formatTextureTail(sn.texture)
  if (props.node && !props.node.editable && props.node.inheritedFrom) {
    return t('studioEditor.tree.previewFrom', { from: props.node.inheritedFrom })
  }
  return ''
})

const shortPath = computed(() => (props.node ? formatTailPath(props.node.path) : ''))

function repaint(): void {
  const canvas = canvasRef.value
  const pv = activePreview.value
  const l = layout.value
  const h = host.value
  if (!canvas || !pv || !l || !h) return
  paintIsolatedNodePreview(canvas, pv, {
    layout: l,
    stageSize: [STAGE_W, STAGE_H],
    textures: h.textures,
    fonts: h.fonts,
    fontVersion: h.fontVersion.value
  })
}

watch(
  () => props.node?.path ?? null,
  async (path) => {
    const seq = ++reqSeq
    fetchedPreview.value = null
    loading.value = false
    if (!path || props.staticPreview || !host.value) return
    loading.value = true
    try {
      const result = await host.value.fetchPreview(path)
      if (seq === reqSeq) fetchedPreview.value = result
    } catch {
      if (seq === reqSeq) fetchedPreview.value = null
    } finally {
      if (seq === reqSeq) loading.value = false
    }
  },
  { immediate: true }
)

watch(
  [
    activePreview,
    layout,
    () => host.value?.fontVersion.value,
    () => host.value?.textureVersion.value
  ],
  async () => {
    await nextTick()
    repaint()
  },
  { immediate: true }
)
</script>

<template>
  <Teleport to="body" :disabled="inline">
    <div
      v-if="node"
      ref="cardRef"
      class="nhc"
      :class="{ 'nhc--floating': !inline }"
      :style="cardPos ? { left: `${cardPos.left}px`, top: `${cardPos.top}px` } : undefined"
    >
      <div class="nhc__stage">
        <canvas
          v-if="layout"
          ref="canvasRef"
          class="nhc__canvas"
          :style="{ width: `${STAGE_W}px`, height: `${STAGE_H}px` }"
        />
        <div v-else-if="loading" class="nhc__empty">
          <span>{{ t('studioEditor.tree.previewLoading') }}</span>
        </div>
        <div v-else class="nhc__empty">
          <EyeOff v-if="!node.visible" :size="16" />
          <Box v-else :size="16" />
          <span>{{ t('studioEditor.tree.previewNoVisual') }}</span>
        </div>
      </div>

      <div class="nhc__meta">
        <div class="nhc__head">
          <span class="nhc__name">{{ node.name }}</span>
          <span class="nhc__badge" :class="{ 'nhc__badge--ro': !node.editable }">
            {{ badgeText }}
          </span>
          <span v-if="!node.editable" class="nhc__ro">
            <Lock :size="10" />
            <span>{{ t('studioEditor.tree.readOnlyBadge') }}</span>
          </span>
        </div>

        <div v-if="sizeText || stageTag || zoomLabel" class="nhc__metrics">
          <span v-if="sizeText" class="nhc__chip">{{ sizeText }}</span>
          <span v-if="posText" class="nhc__chip">{{ posText }}</span>
          <span v-if="layerText" class="nhc__chip">{{ layerText }}</span>
          <span v-if="zoomLabel" class="nhc__chip">{{ zoomLabel }}</span>
          <span v-if="stageTag" class="nhc__chip nhc__chip--accent">{{ stageTag }}</span>
        </div>

        <div v-if="contentSnippet" class="nhc__snippet">{{ contentSnippet }}</div>
        <div class="nhc__path">{{ shortPath }}</div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.nhc {
  width: 264px;
  padding: 8px;
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
  border: 1px solid var(--nw-border-strong);
  box-shadow: 0 8px 24px var(--nw-shadow);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  pointer-events: none;
  user-select: none;
}
.nhc--floating {
  position: fixed;
  z-index: 2600;
}
.nhc__stage {
  position: relative;
  width: 248px;
  height: 136px;
  border-radius: var(--nw-radius-sm);
  overflow: hidden;
  background: var(--nw-bg-base);
  border: 1px solid var(--nw-border);
  display: flex;
  align-items: center;
  justify-content: center;
}
.nhc__canvas {
  display: block;
}
.nhc__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-xs);
  text-align: center;
  padding: 0 12px;
}
.nhc__meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.nhc__head {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.nhc__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  font-weight: 600;
  color: var(--nw-text);
}
.nhc__badge {
  padding: 1px 5px;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-base);
  border: 1px solid var(--nw-border);
  color: var(--nw-text-3);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  flex-shrink: 0;
}
.nhc__badge--ro {
  background: color-mix(in srgb, var(--nw-warning) 14%, var(--nw-bg-base));
  border-color: color-mix(in srgb, var(--nw-warning) 35%, transparent);
  color: var(--nw-warning);
}
.nhc__ro {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 5px;
  border-radius: var(--nw-radius-sm);
  background: color-mix(in srgb, var(--nw-warning) 14%, transparent);
  color: var(--nw-warning);
  font-size: var(--nw-fs-xs);
  flex-shrink: 0;
}
.nhc__metrics {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.nhc__chip {
  padding: 1px 6px;
  border-radius: var(--nw-radius-sm);
  background: var(--nw-bg-raised);
  color: var(--nw-text-2);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  line-height: 1.4;
}
.nhc__chip--accent {
  background: color-mix(in srgb, var(--nw-primary) 14%, var(--nw-bg-raised));
  color: var(--nw-primary);
  font-family: inherit;
}
.nhc__snippet {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nhc__path {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
