<script setup lang="ts">
/** 关系图视图：单击选中、双击打开；选中后与它无关的项目淡出（开启“高亮关联项目”时）。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard } from 'naive-ui'
import type { ProjectCard, ProjectRelationView } from '../../../../../../shared/dto/projects'
import { layoutGraph, NODE_H, NODE_W } from '../../graph-layout'
import { relatedMap } from '../../project-filters'
import { COVER_GRADIENTS } from '../../../../theme/tokens'

const props = defineProps<{
  projects: readonly ProjectCard[]
  relations: readonly ProjectRelationView[]
  selected: string | null
  highlight: boolean
}>()
const emit = defineEmits<{ select: [id: string]; open: [id: string] }>()
const { t } = useI18n()

const ids = computed(() => props.projects.map((p) => p.id))
const layout = computed(() => layoutGraph(ids.value, props.relations))
const byId = computed(() => new Map(props.projects.map((p) => [p.id, p])))
const pos = computed(() => new Map(layout.value.nodes.map((n) => [n.id, n])))
const related = computed(() => relatedMap(props.highlight ? props.selected : null, props.relations))
/** 与卡片视图一致：选中的项目有关联时，其余项目淡出。 */
const dimmed = (id: string): boolean =>
  related.value.size > 0 && id !== props.selected && !related.value.has(id)
const initial = (id: string): string => Array.from(byId.value.get(id)?.name.trim() ?? '?')[0] ?? '?'

/** 边从依赖方的左侧连到被依赖方的右侧。 */
const edges = computed(() =>
  props.relations.flatMap((r) => {
    const a = pos.value.get(r.from)
    const b = pos.value.get(r.to)
    if (!a || !b) return []
    const x1 = a.x
    const y1 = a.y + NODE_H / 2
    const x2 = b.x + NODE_W
    const y2 = b.y + NODE_H / 2
    const mid = (x1 + x2) / 2
    return [
      {
        key: `${r.from}>${r.to}`,
        d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`,
        ok: r.ok,
        label: `≥ ${r.constraint}`,
        lx: mid,
        ly: (y1 + y2) / 2 - 4,
        dim: dimmed(r.from) || dimmed(r.to)
      }
    ]
  })
)

/** 没有封面图片时，方块用预设渐变的主色。 */
const tileColor = (id: string): string => {
  const preset = byId.value.get(id)?.coverPreset ?? 0
  return COVER_GRADIENTS[preset % COVER_GRADIENTS.length]?.[0] ?? ''
}
</script>

<template>
  <NCard size="small" :title="t('projects.views.graph')">
    <template #header-extra>
      <span class="hint">{{ t('projects.graph.hint') }}</span>
    </template>
    <div class="scroll">
      <svg
        :width="layout.width"
        :height="layout.height"
        class="graph"
        role="img"
        :aria-label="t('projects.views.graph')"
      >
        <defs>
          <marker
            id="nw-graph-arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="7"
            markerHeight="7"
            orient="auto"
          >
            <path d="M0 0 L8 4 L0 8 z" class="arrow" />
          </marker>
          <clipPath id="nw-graph-node-text">
            <rect x="44" y="0" :width="NODE_W - 50" :height="NODE_H" />
          </clipPath>
        </defs>
        <g
          v-for="e in edges"
          :key="e.key"
          class="edge"
          :class="{ 'is-bad': !e.ok, 'is-dim': e.dim }"
        >
          <path :d="e.d" marker-end="url(#nw-graph-arrow)" />
          <text :x="e.lx" :y="e.ly" text-anchor="middle">{{ e.label }}</text>
        </g>
        <g
          v-for="n in layout.nodes"
          :key="n.id"
          class="node"
          :class="{ 'is-selected': n.id === selected, 'is-dim': dimmed(n.id) }"
          :transform="`translate(${n.x} ${n.y})`"
          @click="emit('select', n.id)"
          @dblclick="emit('open', n.id)"
        >
          <rect :width="NODE_W" :height="NODE_H" rx="6" />
          <rect
            v-if="!byId.get(n.id)?.iconUrl"
            x="6"
            y="6"
            width="32"
            height="32"
            rx="7"
            class="tile"
            :style="{ fill: tileColor(n.id) }"
          />
          <text
            v-if="!byId.get(n.id)?.iconUrl"
            x="22"
            y="27"
            text-anchor="middle"
            class="tile-text"
          >
            {{ initial(n.id) }}
          </text>
          <image
            v-if="byId.get(n.id)?.iconUrl"
            :href="byId.get(n.id)?.iconUrl"
            x="6"
            y="6"
            width="32"
            height="32"
          />
          <title>{{ byId.get(n.id)?.name ?? '' }}</title>
          <g clip-path="url(#nw-graph-node-text)">
            <text x="46" y="19" class="name">{{ byId.get(n.id)?.name }}</text>
            <text x="46" y="34" class="sub">{{ byId.get(n.id)?.version ?? '' }}</text>
          </g>
        </g>
      </svg>
    </div>
  </NCard>
</template>

<style scoped>
.hint {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.scroll {
  overflow: auto;
}

.graph {
  display: block;
}

.node {
  cursor: pointer;
  transition: opacity var(--nw-dur) var(--nw-ease);
}

.node rect {
  fill: var(--nw-bg-strong);
  stroke: var(--nw-border-strong);
}

.node:hover rect {
  stroke: var(--nw-text-3);
}

.node.is-selected rect {
  stroke: var(--nw-primary);
  stroke-width: 2;
}

.node .tile {
  fill: var(--nw-primary-soft);
  stroke: none;
}

.node .tile-text {
  fill: var(--nw-on-color);
  font-size: 14px;
  font-weight: 600;
}

.node image {
  image-rendering: pixelated;
}

.node .name {
  fill: var(--nw-text);
  font-size: 13px;
}

.node .sub {
  fill: var(--nw-text-3);
  font-family: var(--nw-mono);
  font-size: 12px;
}

.edge path {
  fill: none;
  stroke: var(--nw-rel-depends);
  stroke-width: 1.5;
}

.edge text {
  fill: var(--nw-text-3);
  font-family: var(--nw-mono);
  font-size: 12px;
}

.edge.is-bad path {
  stroke: var(--nw-warning);
  stroke-dasharray: 4 3;
}

.arrow {
  fill: var(--nw-rel-depends);
}

.node.is-dim,
.edge.is-dim {
  opacity: 0.25;
}
</style>
