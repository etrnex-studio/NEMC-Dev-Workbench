<script setup lang="ts">
/** 日志来源列表：按项目分组；支持收起为图标轨（SourceRail），展收期间平滑滑入滑出。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTooltip } from 'naive-ui'
import { FileText, PanelLeftClose, X } from 'lucide-vue-next'
import type { LogSourceView } from '../../../../../shared/dto/logs'
import { isRunning } from '../../../../../shared/dto/testing'
import { pad2 } from '../../../lib/date-format'
import SourceRail, { type SourceGroup } from './SourceRail.vue'

const props = defineProps<{
  sources: readonly LogSourceView[]
  selectedId: string | null
  expanded: boolean
  reserved: boolean
}>()
const emit = defineEmits<{
  select: [id: string]
  dismiss: [id: string]
  toggle: []
  afterLeave: []
}>()
const { t } = useI18n()

const isLive = (s: LogSourceView): boolean => s.kind === 'live' && isRunning(s.state)

const groups = computed<SourceGroup[]>(() => {
  const byProject = new Map<string, LogSourceView[]>()
  for (const s of [...props.sources].sort((a, b) => b.startedAt - a.startedAt)) {
    byProject.set(s.projectId, [...(byProject.get(s.projectId) ?? []), s])
  }
  return [...byProject].map(([id, items]) => ({ id, name: items[0]?.projectName || id, items }))
})

function timeOf(ms: number): string {
  const d = new Date(ms)
  const today = new Date().toDateString() === d.toDateString()
  const clock = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  return today ? clock : `${d.getMonth() + 1}-${pad2(d.getDate())} ${clock}`
}
</script>

<template>
  <aside class="sider" :aria-label="t('logs.sources')">
    <Transition name="nw-side-left" @after-leave="emit('afterLeave')">
      <div v-if="expanded" key="full" class="sider__full">
        <nav class="sources">
          <p v-if="sources.length === 0" class="empty">{{ t('logs.noSources') }}</p>
          <section v-for="g in groups" :key="g.id" class="group">
            <h3 class="group__title" :title="g.name">{{ g.name }}</h3>
            <button
              v-for="s in g.items"
              :key="s.id"
              type="button"
              class="item"
              :class="{ 'is-active': s.id === selectedId, 'is-ended': !isLive(s) }"
              @click="emit('select', s.id)"
            >
              <FileText v-if="s.kind === 'history'" :size="13" class="item__icon" />
              <NTooltip v-else>
                <template #trigger>
                  <span class="dot" :class="`dot--${s.state}`" />
                </template>
                {{ t(`logs.states.${s.state}`) }}
              </NTooltip>
              <span class="item__name" :title="s.saveName">{{ s.saveName }}</span>
              <span v-if="s.errorCount" class="item__errors">{{ s.errorCount }}</span>
              <span class="item__time">{{ timeOf(s.startedAt) }}</span>
              <span class="item__slot">
                <span
                  v-if="!isLive(s)"
                  class="item__close"
                  role="button"
                  :aria-label="t('logs.dismiss')"
                  @click.stop="emit('dismiss', s.id)"
                >
                  <X :size="12" />
                </span>
              </span>
            </button>
          </section>
        </nav>
        <div class="sider__foot">
          <button
            type="button"
            class="sider__toggle"
            :aria-label="t('logs.sider.collapse')"
            aria-expanded="true"
            @click="emit('toggle')"
          >
            <PanelLeftClose :size="15" />
            <span>{{ t('logs.sider.collapse') }}</span>
            <kbd class="sider__kbd">{{ t('logs.sider.shortcut') }}</kbd>
          </button>
        </div>
      </div>
    </Transition>

    <Transition name="nw-fade">
      <SourceRail
        v-if="!expanded && !reserved"
        key="rail"
        :groups="groups"
        :selected-id="selectedId"
        :format-time="timeOf"
        @select="(id) => emit('select', id)"
        @toggle="emit('toggle')"
      />
    </Transition>
  </aside>
</template>

<style scoped>
.sider {
  position: relative;
  display: grid;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.sider__full {
  grid-area: 1 / 1;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  min-width: 0;
  min-height: 0;
}

.sources {
  display: grid;
  align-content: start;
  gap: var(--nw-sp-3);
  overflow-y: auto;
  padding: var(--nw-sp-2);
}

.empty {
  margin: var(--nw-sp-3) var(--nw-sp-2);
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.group {
  display: grid;
  gap: 2px;
}

.group__title {
  overflow: hidden;
  margin: 0 var(--nw-sp-2) var(--nw-sp-1);
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  width: 100%;
  min-width: 0;
  padding: 6px var(--nw-sp-2);
  border: 0;
  border-radius: var(--nw-radius-md);
  background: none;
  color: var(--nw-text-2);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--nw-dur) var(--nw-ease);
}

.item:hover {
  background: var(--nw-bg-raised);
}

.item.is-active {
  background: var(--nw-primary-soft);
  color: var(--nw-text);
}

.item.is-ended .item__name {
  color: var(--nw-text-3);
}

.item__icon {
  flex: none;
  color: var(--nw-text-3);
}

.item__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item__errors {
  flex: none;
  padding: 0 6px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--nw-error) 22%, transparent);
  color: var(--nw-error);
  font-size: var(--nw-fs-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.item__time {
  flex: none;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.item__slot {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 16px;
  height: 16px;
}

.item__close {
  display: inline-grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: var(--nw-radius-sm);
  color: var(--nw-text-3);
  opacity: 0;
  pointer-events: none;
  transition:
    opacity var(--nw-dur-fast) var(--nw-ease),
    color var(--nw-dur-fast) var(--nw-ease);
}

.item:hover .item__close,
.item:focus-within .item__close {
  opacity: 1;
  pointer-events: auto;
}

.item__close:hover {
  color: var(--nw-text);
}

.sider__foot {
  padding: var(--nw-sp-2);
  border-top: 1px solid var(--nw-border);
}

.sider__toggle {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  width: 100%;
  padding: 6px var(--nw-sp-2);
  border: 0;
  border-radius: var(--nw-radius-md);
  background: none;
  color: var(--nw-text-3);
  font: inherit;
  font-size: var(--nw-fs-sm);
  cursor: pointer;
  transition:
    background-color var(--nw-dur) var(--nw-ease),
    color var(--nw-dur) var(--nw-ease);
}

.sider__toggle:hover {
  background: var(--nw-bg-raised);
  color: var(--nw-text);
}

.sider__kbd {
  margin-left: auto;
  padding: 1px 5px;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-sm);
  color: var(--nw-text-3);
  font: var(--nw-fs-xs) var(--nw-mono);
}

.dot {
  flex: none;
  width: 8px;
  height: 8px;
  margin: 0 3px;
  border-radius: 50%;
  background: var(--nw-text-3);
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
