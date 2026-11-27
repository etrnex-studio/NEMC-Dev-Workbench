<script setup lang="ts">
/** 日志来源列表：按项目分组；运行中的实例带状态点，已结束的与历史日志可以移除（日志文件保留）。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTooltip } from 'naive-ui'
import { FileText, X } from 'lucide-vue-next'
import type { LogSourceView } from '../../../../../shared/dto/logs'
import { isRunning } from '../../../../../shared/dto/testing'
import { pad2 } from '../../../lib/date-format'

const props = defineProps<{ sources: readonly LogSourceView[]; selectedId: string | null }>()
const emit = defineEmits<{ select: [id: string]; dismiss: [id: string] }>()
const { t } = useI18n()

const isLive = (s: LogSourceView): boolean => s.kind === 'live' && isRunning(s.state)

const groups = computed(() => {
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
  <nav class="sources" :aria-label="t('logs.sources')">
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
        <span class="item__name">{{ s.saveName }}</span>
        <span v-if="s.errorCount" class="item__errors">{{ s.errorCount }}</span>
        <span class="item__time">{{ timeOf(s.startedAt) }}</span>
        <span
          v-if="!isLive(s)"
          class="item__close"
          role="button"
          :aria-label="t('logs.dismiss')"
          @click.stop="emit('dismiss', s.id)"
        >
          <X :size="12" />
        </span>
      </button>
    </section>
  </nav>
</template>

<style scoped>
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
  display: grid;
  grid-template-columns: 14px minmax(0, 1fr) auto auto 14px;
  align-items: center;
  gap: var(--nw-sp-2);
  width: 100%;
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
  color: var(--nw-text-3);
}

.item__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item__errors {
  padding: 0 6px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--nw-error) 22%, transparent);
  color: var(--nw-error);
  font-size: var(--nw-fs-xs);
}

.item__time {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  font-variant-numeric: tabular-nums;
}

.item__close {
  display: inline-flex;
  visibility: hidden;
  color: var(--nw-text-3);
}

.item:hover .item__close {
  visibility: visible;
}

.dot {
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
