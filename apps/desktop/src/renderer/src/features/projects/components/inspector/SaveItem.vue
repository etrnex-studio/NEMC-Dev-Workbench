<script setup lang="ts">
/** 测试存档一行：世界缩略图（没有时用项目封面）、存档名称、所属项目与时间；运行中显示状态点，否则右侧为进入。 */
import { useI18n } from 'vue-i18n'
import { NButton, NTooltip } from 'naive-ui'
import { Play } from 'lucide-vue-next'
import type { ProjectType } from '../../../../../../shared/dto/projects'
import ProjectCover from '../../../../components/domain/ProjectCover.vue'
import { formatMonthDay } from '../../../../lib/date-format'
import MarqueeText from '../../../../components/base/MarqueeText.vue'
import { isRunning, type TestSaveView } from '../../../../../../shared/dto/testing'

defineProps<{
  session: TestSaveView
  project: { name: string; iconUrl: string; type: ProjectType | null; coverPreset: number } | null
  busy: boolean
  disabled: boolean
}>()
const emit = defineEmits<{ enter: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="save">
    <img v-if="session.iconUrl" class="save__thumb" :src="session.iconUrl" alt="" />
    <ProjectCover
      v-else
      class="save__thumb"
      :icon-url="project?.iconUrl ?? ''"
      :name="project?.name ?? session.name"
      :type="project?.type ?? null"
      :preset="project?.coverPreset ?? 0"
      :size="32"
    />
    <div class="save__main">
      <MarqueeText :text="session.name" />
      <MarqueeText
        class="save__meta"
        :text="`${project?.name ?? t('projects.saves.unknownProject')} · ${formatMonthDay(session.lastLaunchedAt ?? session.createdAt)}`"
      />
    </div>
    <NTooltip v-if="isRunning(session.instance?.state)">
      <template #trigger><span class="save__live" /></template>
      {{ t(`projects.testing.states.${session.instance?.state}`) }}
    </NTooltip>
    <NTooltip v-else>
      <template #trigger>
        <NButton
          quaternary
          size="small"
          :loading="busy"
          :disabled="disabled"
          :aria-label="t('projects.testing.enter')"
          @click="emit('enter')"
        >
          <template #icon><Play :size="14" /></template>
        </NButton>
      </template>
      {{ t('projects.testing.enter') }}
    </NTooltip>
  </div>
</template>

<style scoped>
.save {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 4px 6px;
  border-radius: var(--nw-radius-sm);
}

.save:hover {
  background: var(--nw-bg-strong);
}

.save__thumb {
  flex: none;
  width: 44px;
  height: 32px;
  border-radius: var(--nw-radius-sm);
  object-fit: cover;
}

.save__main {
  flex: 1;
  display: grid;
  min-width: 0;
}

.save__meta {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.save__live {
  width: 8px;
  height: 8px;
  margin: 0 var(--nw-sp-2);
  border-radius: 50%;
  background: var(--nw-success);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--nw-success) 25%, transparent);
}
</style>
