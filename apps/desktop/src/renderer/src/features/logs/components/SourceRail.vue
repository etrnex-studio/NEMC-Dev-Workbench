<script setup lang="ts">
/** 日志来源栏收起态的图标轨：悬停或聚焦时以浮层展示实例全名、状态与项目时间。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { FileText, PanelLeftOpen } from 'lucide-vue-next'
import type { LogSourceView } from '../../../../../shared/dto/logs'
import { isRunning } from '../../../../../shared/dto/testing'
import SourceFlyout, { type SourceFlyoutItem } from './SourceFlyout.vue'

export interface SourceGroup {
  readonly id: string
  readonly name: string
  readonly items: readonly LogSourceView[]
}

type FlyoutContent = Omit<SourceFlyoutItem, 'x' | 'y'>

const props = defineProps<{
  groups: readonly SourceGroup[]
  selectedId: string | null
  formatTime: (ms: number) => string
}>()
const emit = defineEmits<{ select: [id: string]; toggle: [] }>()
const { t } = useI18n()
const flyout = ref<SourceFlyoutItem | null>(null)

const isLive = (s: LogSourceView): boolean => s.kind === 'live' && isRunning(s.state)

function monogramOf(name: string): string {
  const first = [...name.trim()][0]
  return first ? first.toUpperCase() : '#'
}

function toneOf(s: LogSourceView): 'default' | 'success' | 'info' | 'error' {
  if (s.kind === 'history') return 'default'
  if (s.state === 'ready') return 'success'
  if (s.state === 'starting' || s.state === 'unavailable') return 'info'
  if (s.state === 'lost') return 'error'
  return 'default'
}

function sourceFlyout(s: LogSourceView): FlyoutContent {
  return {
    title: s.saveName,
    subtitle: `${s.projectName || s.projectId} · ${props.formatTime(s.startedAt)}`,
    badge: s.kind === 'history' ? t('logs.history') : s.state ? t(`logs.states.${s.state}`) : null,
    tone: toneOf(s),
    errorText: s.errorCount ? t('logs.status.errors', { n: s.errorCount }) : null
  }
}

function showFlyout(event: MouseEvent | FocusEvent, content: FlyoutContent): void {
  const target = event.currentTarget
  if (!(target instanceof HTMLElement)) return
  const rect = target.getBoundingClientRect()
  flyout.value = { ...content, x: rect.right + 12, y: rect.top + rect.height / 2 }
}

const hideFlyout = (): void => void (flyout.value = null)

watch(() => props.groups, hideFlyout)
</script>

<template>
  <div class="sider-rail">
    <nav class="rail" @scroll="hideFlyout">
      <template v-for="(g, gi) in groups" :key="g.id">
        <div v-if="gi > 0" class="rail__divider" aria-hidden="true" />
        <button
          v-for="s in g.items"
          :key="s.id"
          type="button"
          class="rail__item"
          :class="{ 'is-active': s.id === selectedId, 'is-ended': !isLive(s) }"
          :aria-label="s.saveName"
          @click="emit('select', s.id)"
          @mouseenter="showFlyout($event, sourceFlyout(s))"
          @focus="showFlyout($event, sourceFlyout(s))"
          @mouseleave="hideFlyout"
          @blur="hideFlyout"
        >
          <FileText v-if="s.kind === 'history'" :size="17" class="rail__icon" />
          <template v-else>
            <span class="rail__mono">{{ monogramOf(s.saveName) }}</span>
            <span class="rail__dot" :class="`dot--${s.state}`" />
          </template>
          <span v-if="s.errorCount" class="rail__err-dot" />
        </button>
      </template>
    </nav>
    <div class="rail__foot">
      <button
        type="button"
        class="rail__item"
        :aria-label="t('logs.sider.expand')"
        aria-expanded="false"
        @click="emit('toggle')"
        @mouseenter="
          showFlyout($event, {
            title: t('logs.sider.expand'),
            shortcut: t('logs.sider.shortcut')
          })
        "
        @focus="
          showFlyout($event, {
            title: t('logs.sider.expand'),
            shortcut: t('logs.sider.shortcut')
          })
        "
        @mouseleave="hideFlyout"
        @blur="hideFlyout"
      >
        <PanelLeftOpen :size="17" />
      </button>
    </div>
    <SourceFlyout :item="flyout" />
  </div>
</template>

<style scoped>
.sider-rail {
  grid-area: 1 / 1;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  min-width: 0;
  min-height: 0;
}

.rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  overflow-y: auto;
  padding: var(--nw-sp-2) 0;
}

.rail__foot {
  display: flex;
  justify-content: center;
  padding: var(--nw-sp-2);
  border-top: 1px solid var(--nw-border);
}

.rail__divider {
  width: 24px;
  height: 1px;
  margin: 2px 0;
  background: var(--nw-border);
}

.rail__item {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: var(--nw-radius-md);
  background: none;
  color: var(--nw-text-2);
  font: inherit;
  cursor: pointer;
  transition:
    background-color var(--nw-dur) var(--nw-ease),
    color var(--nw-dur) var(--nw-ease),
    transform var(--nw-dur-fast) var(--nw-ease);
}

.rail__item:hover {
  background: var(--nw-bg-raised);
  color: var(--nw-text);
  transform: translateY(-1px);
}

.rail__item.is-active {
  background: var(--nw-primary-soft);
  color: var(--nw-text);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--nw-primary) 35%, transparent);
}

.rail__item.is-ended {
  color: var(--nw-text-3);
}

.rail__mono {
  font-size: var(--nw-fs-sm);
  font-weight: 600;
  line-height: 1;
}

.rail__icon {
  color: inherit;
}

.rail__dot {
  position: absolute;
  right: 4px;
  bottom: 4px;
  width: 8px;
  height: 8px;
  border: 2px solid var(--nw-bg-base);
  border-radius: 50%;
  background: var(--nw-text-3);
}

.rail__err-dot {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--nw-error);
}

.dot--ready {
  background: var(--nw-success);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--nw-success) 22%, transparent);
}

.dot--starting,
.dot--unavailable {
  background: var(--nw-info);
}

.dot--lost {
  background: var(--nw-error);
}
</style>
