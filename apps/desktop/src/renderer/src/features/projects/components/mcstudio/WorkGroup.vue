<script setup lang="ts">
/** 一类作品：勾选、名称、MC Studio 类型名、修改时间、提醒与导入进度；不支持的作品不可勾选。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NCheckbox, NProgress, NTag, NTooltip } from 'naive-ui'
import StatusDot from '../../../../components/base/StatusDot.vue'
import {
  canImport,
  type RowState,
  type RowStatus,
  type WorkGroup
} from '../../composables/mcstudio-works'

const props = defineProps<{
  group: WorkGroup
  selected: ReadonlySet<string>
  status: Readonly<Record<string, RowStatus | null>>
  locked: boolean
}>()
const emit = defineEmits<{ toggle: [key: string, on: boolean] }>()
const { t, locale } = useI18n()

const STATE_TONES: Readonly<Record<RowState, 'default' | 'info' | 'success' | 'error'>> = {
  waiting: 'default',
  copying: 'info',
  done: 'success',
  failed: 'error'
}

const rows = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' })
  return props.group.works.map((work) => {
    const status = props.status[work.key] ?? null
    return {
      work,
      status,
      importable: canImport(work),
      selectable: canImport(work) && !props.locked && status?.state !== 'done',
      updated:
        work.updatedAt === null
          ? ''
          : t('projects.mcstudio.updated', { time: format.format(work.updatedAt) })
    }
  })
})
</script>

<template>
  <NCard size="small" class="group">
    <template #header>
      <span class="group__title">
        {{ t(`projects.mcstudio.groups.${group.key}`) }}
        <span class="group__count">{{ group.works.length }}</span>
      </span>
    </template>
    <ul class="rows">
      <li
        v-for="(row, i) in rows"
        :key="row.work.key"
        class="row nw-rise"
        :class="{ 'is-disabled': !row.importable }"
        :style="{ '--i': i }"
      >
        <NCheckbox
          :checked="selected.has(row.work.key)"
          :disabled="!row.selectable"
          @update:checked="(on: boolean) => emit('toggle', row.work.key, on)"
        />
        <div class="row__main">
          <div class="row__head">
            <span class="row__name" :title="row.work.name">{{ row.work.name }}</span>
            <span class="row__type">{{ row.work.typeName }}</span>
            <NTooltip v-if="row.work.hasGit">
              <template #trigger>
                <span class="row__git">
                  <StatusDot tone="success" />
                  {{ t('projects.mcstudio.hasGit') }}
                </span>
              </template>
              {{ t('projects.mcstudio.hasGitHint') }}
            </NTooltip>
            <span class="row__time">{{ row.updated }}</span>
          </div>
          <div v-if="row.work.unsupported" class="row__reason">{{ row.work.unsupported }}</div>
          <div v-if="row.work.unsaved || row.work.customDirMissing" class="row__warnings">
            <NTag v-if="row.work.unsaved" size="small" :bordered="false" type="warning">
              {{ t('projects.mcstudio.warnings.unsaved') }}
            </NTag>
            <NTag v-if="row.work.customDirMissing" size="small" :bordered="false" type="warning">
              {{ t('projects.mcstudio.warnings.customDirMissing') }}
            </NTag>
          </div>
          <div v-if="row.status" class="row__progress">
            <NTag size="small" :bordered="false" :type="STATE_TONES[row.status.state]">
              {{ t(`projects.mcstudio.states.${row.status.state}`) }}
            </NTag>
            <NProgress
              v-if="row.status.state === 'copying' && row.status.percent !== null"
              class="row__bar"
              type="line"
              :percentage="row.status.percent"
              :show-indicator="false"
              :height="6"
            />
            <span v-if="row.status.message" class="row__message">{{ row.status.message }}</span>
          </div>
        </div>
      </li>
    </ul>
  </NCard>
</template>

<style scoped>
.group__title {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.group__count {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.rows {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  align-items: flex-start;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-2) 0;
  border-top: 1px solid var(--nw-border);
}

.row:first-child {
  border-top: none;
}

.row.is-disabled .row__name {
  color: var(--nw-text-3);
}

.row__main {
  flex: 1;
  display: grid;
  gap: var(--nw-sp-1);
  min-width: 0;
}

.row__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.row__name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-weight: 500;
}

.row__type {
  flex: none;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  white-space: nowrap;
}

.row__git {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: none;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
  white-space: nowrap;
}

.row__time {
  margin-left: auto;
  flex: none;
  font-size: var(--nw-fs-sm);
  font-variant-numeric: tabular-nums;
  color: var(--nw-text-3);
  white-space: nowrap;
}

.row__reason,
.row__message {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.row__warnings,
.row__progress {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.row__bar {
  flex: 1;
  min-width: 120px;
  max-width: 320px;
}
</style>
