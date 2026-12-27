<script setup lang="ts">
/**
 * 项目卡片：封面（仅可行动状态显示角标）、三层清爽正文（标题+版本 / 语义状态点+包短标 / Git 分支+时间）。
 * 单击选中（右侧面板显示完整详情与关系），双击或回车打开项目；目录异常时页脚换成处理按钮。
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDropdown, NTag } from 'naive-ui'
import { Ellipsis, GitBranch } from 'lucide-vue-next'
import type {
  ExportFormat,
  ProjectCard,
  ProjectRelationView
} from '../../../../../shared/dto/projects'
import StatusDot, { type StatusDotTone } from '../../../components/base/StatusDot.vue'
import { fixesOf, HEALTH_TONES, typeKey, type HealthFix } from '../labels'
import { projectTime, type RelationCounts } from '../project-filters'
import { dangerOptions, exportOptions } from '../project-menu'
import { canUpdate, STATUS_TONES, type PlatformInfo } from '../project-platform'
import { relativeLabel } from '../project-time'
import CardCover from './card/CardCover.vue'

export type CardMenuAction =
  'open' | 'openFolder' | 'openEditor' | 'test' | 'remove' | `export:${ExportFormat}`
/** 选中状态：selected 为当前项目；关系类型为与当前项目相关；dimmed 为高亮时的无关项目。 */
export type CardState = 'selected' | ProjectRelationView['type'] | 'dimmed' | null

const props = defineProps<{
  project: ProjectCard
  busy: boolean
  editorAvailable: boolean
  /** undefined 为平台信息尚未读取；null 为读取失败。 */
  info: PlatformInfo | null | undefined
  rel: RelationCounts
  state: CardState
}>()
const emit = defineEmits<{
  select: []
  open: []
  menu: [action: CardMenuAction]
  fix: [kind: HealthFix]
}>()
const { t } = useI18n()

const healthy = computed(() => props.project.health === 'ok')
const git = computed(() => props.project.git)
const time = computed(() => relativeLabel(t, projectTime(props.project), Date.now()))
const updatable = computed(() => canUpdate(props.project, props.info ?? null))
const packLabel = computed(() => {
  const shorts = props.project.packKinds.map((k) => t(`projects.packShort.${k}`))
  return shorts.length > 0 ? shorts.join(' · ') : t(typeKey(props.project.type))
})
const statusDisplay = computed<{ label: string; tone: StatusDotTone }>(() => {
  if (props.info) {
    const raw = STATUS_TONES[props.info.status]
    const tone: StatusDotTone =
      raw === 'success' || raw === 'info' || raw === 'warning' || raw === 'error' ? raw : 'muted'
    return { label: t(`listing.status.${props.info.status}`), tone }
  }
  if (props.project.bindingCount === 0) {
    return { label: t('projects.card.unbound'), tone: 'muted' }
  }
  return { label: t('projects.card.statusUnknown'), tone: 'muted' }
})
const menu = computed(() => [
  { key: 'open', label: t('projects.actions.openProject') },
  { key: 'test', label: t('projects.actions.test') },
  { key: 'openFolder', label: t('projects.actions.openFolder') },
  {
    key: 'openEditor',
    label: props.editorAvailable
      ? t('projects.actions.openEditor')
      : t('projects.actions.editorMissing'),
    disabled: !props.editorAvailable
  },
  { type: 'divider', key: 'd' },
  ...exportOptions(t, props.project.type),
  { type: 'divider', key: 'd2' },
  ...dangerOptions(t, false)
])

const menuOpen = ref(false)
const onMenu = (key: string | number): void => emit('menu', key as CardMenuAction)
const open = (): void => void (healthy.value && emit('open'))
</script>

<template>
  <div
    class="card"
    :class="[
      state ? `is-${state}` : '',
      state === 'selected' ? 'nw-grad-frame nw-beam-top' : '',
      menuOpen ? 'is-menu-open' : '',
      healthy ? 'is-healthy' : 'is-unhealthy'
    ]"
    role="button"
    tabindex="0"
    @click="emit('select')"
    @dblclick="open"
    @keydown.enter.self="open"
  >
    <CardCover
      :icon-url="project.iconUrl"
      :name="project.name"
      :type="project.type"
      :preset="project.coverPreset"
      :background-url="project.backgroundUrl"
      hide-type
    >
      <template #flag>
        <NTag v-if="!healthy" size="small" :bordered="false" :type="HEALTH_TONES[project.health]">
          {{ t(`projects.health.${project.health}`) }}
        </NTag>
        <span v-else-if="updatable" class="cover-badge is-info">
          {{ t('projects.card.updatable') }}
        </span>
        <span v-else-if="rel.missing" class="cover-badge is-warning">
          {{ t('projects.card.missingDeps', { n: rel.missing }) }}
        </span>
        <NDropdown
          v-if="healthy"
          trigger="click"
          :options="menu"
          @select="onMenu"
          @update:show="(v: boolean) => (menuOpen = v)"
        >
          <button
            type="button"
            class="cover-more"
            :aria-label="t('projects.actions.more')"
            @click.stop
          >
            <Ellipsis :size="14" />
          </button>
        </NDropdown>
      </template>
    </CardCover>
    <div class="body">
      <div class="title">
        <span class="name" :title="project.name">{{ project.name }}</span>
        <span v-if="project.version" class="ver mono">{{ `v${project.version}` }}</span>
      </div>
      <template v-if="healthy">
        <div class="meta">
          <span class="status" :class="`is-${statusDisplay.tone}`">
            <StatusDot :tone="statusDisplay.tone" />
            <span>{{ statusDisplay.label }}</span>
          </span>
          <span class="pack mono ellipsis">{{ packLabel }}</span>
        </div>
        <div class="foot">
          <span class="branch" :title="git?.branch ?? ''">
            <template v-if="git?.isRepo">
              <GitBranch :size="12" />
              <span class="mono ellipsis">{{ git.branch ?? t('projects.list.noBranch') }}</span>
              <span v-if="git.changes > 0" class="dirty mono">{{ `·${git.changes}` }}</span>
            </template>
            <span v-else class="muted">
              {{ git ? t('projects.list.noRepo') : t('projects.list.gitUnavailable') }}
            </span>
          </span>
          <span class="time">{{ time }}</span>
        </div>
      </template>
      <template v-else>
        <div class="path" :title="project.path">{{ project.path }}</div>
        <div class="foot foot--fix">
          <NButton
            v-for="kind in fixesOf(project.health)"
            :key="kind"
            size="tiny"
            :loading="busy"
            @click.stop="emit('fix', kind)"
          >
            {{ t(`projects.actions.${kind}`) }}
          </NButton>
          <NButton size="tiny" quaternary :disabled="busy" @click.stop="emit('menu', 'remove')">
            {{ t('projects.actions.remove') }}
          </NButton>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  contain: layout style;
  content-visibility: auto;
  contain-intrinsic-size: auto 216px;
  border-radius: var(--nw-radius-lg);
  color: var(--nw-text);
  cursor: pointer;
  transition:
    border-color var(--nw-dur) var(--nw-ease),
    box-shadow var(--nw-dur) var(--nw-ease),
    opacity var(--nw-dur) var(--nw-ease),
    transform var(--nw-dur-fast) var(--nw-ease);
}

.card:not(.nw-grad-frame) {
  border: 1px solid var(--nw-border);
  background: var(--nw-bg-raised);
}

.card:not(.nw-grad-frame):hover {
  border-color: var(--nw-border-control);
}

.card:hover {
  transform: translateY(-1px);
}

.card:hover :deep(.art__icon) {
  transform: scale(1.04);
}

.card:focus-visible {
  outline: 2px solid var(--nw-primary);
  outline-offset: 1px;
}

.card.is-depends {
  border-color: var(--nw-rel-depends);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--nw-rel-depends) 55%, transparent);
}

.card.is-dimmed {
  opacity: 0.42;
}

.card.is-unhealthy :deep(.art) {
  filter: grayscale(1);
}

/* 压在深色封面图上的高对比角标，兼顾浅色与深色主题可读性 */
.cover-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: var(--nw-radius-sm);
  font-size: var(--nw-fs-xs);
  font-weight: 500;
  line-height: 1;
  background: color-mix(in srgb, var(--nw-bg-sunken) 84%, transparent);
  color: var(--nw-on-color);
  border: 1px solid color-mix(in srgb, var(--nw-on-color) 20%, transparent);
  backdrop-filter: blur(6px);
}

.cover-badge.is-info {
  border-color: color-mix(in srgb, var(--nw-info) 50%, transparent);
  color: var(--nw-info);
}

.cover-badge.is-warning {
  border-color: color-mix(in srgb, var(--nw-warning) 55%, transparent);
  color: var(--nw-warning);
}

.cover-more {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--nw-radius-md);
  background: color-mix(in srgb, var(--nw-bg-sunken) 34%, transparent);
  color: color-mix(in srgb, var(--nw-on-color) 84%, transparent);
  backdrop-filter: blur(8px);
  cursor: pointer;
  opacity: 0;
  transform: translateY(-3px) scale(0.92);
  pointer-events: none;
  transition:
    opacity var(--nw-dur) var(--nw-ease-out),
    transform var(--nw-dur) var(--nw-ease-out),
    background-color var(--nw-dur-fast) var(--nw-ease),
    border-color var(--nw-dur-fast) var(--nw-ease),
    color var(--nw-dur-fast) var(--nw-ease);
}

.cover-more:hover {
  background: color-mix(in srgb, var(--nw-bg-sunken) 60%, transparent);
  border-color: color-mix(in srgb, var(--nw-on-color) 18%, transparent);
  color: var(--nw-on-color);
}

.cover-more:active {
  transform: scale(0.92);
}

.card:hover .cover-more,
.card:focus-within .cover-more,
.card.is-menu-open .cover-more {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto;
}

.body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 14px 12px;
  min-width: 0;
}

.title,
.meta {
  display: flex;
  align-items: center;
  min-width: 0;
}

.title {
  gap: 6px;
  min-height: 22px;
}

.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: var(--nw-fs);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ver {
  flex: none;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.meta {
  justify-content: space-between;
  gap: var(--nw-sp-2);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--nw-text-2);
  white-space: nowrap;
}

.status.is-error {
  color: var(--nw-error);
}

.status.is-muted {
  color: var(--nw-text-3);
}

.pack {
  flex: 0 1 auto;
  color: var(--nw-text-3);
}

.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-2);
  min-height: 22px;
  padding-top: 8px;
  margin-top: 2px;
  border-top: 1px solid color-mix(in srgb, var(--nw-border) 72%, transparent);
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.foot--fix {
  justify-content: flex-start;
}

.branch {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  color: var(--nw-text-2);
}

.branch svg {
  flex: none;
  color: var(--nw-text-3);
}

.dirty {
  flex: none;
  color: var(--nw-warning);
}

.time {
  flex: none;
  white-space: nowrap;
}

.path,
.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.path {
  color: var(--nw-text-3);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
}

.mono {
  font-family: var(--nw-mono);
}

.ellipsis {
  min-width: 0;
}

.muted {
  color: var(--nw-text-3);
}
</style>
