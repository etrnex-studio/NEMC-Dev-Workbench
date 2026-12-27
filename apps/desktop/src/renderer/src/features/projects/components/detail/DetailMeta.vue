<script setup lang="ts">
/** 详情页头的元信息：类型、位置、状态、路径（可复制）、分支与关联的平台组件。 */
import { useI18n } from 'vue-i18n'
import { NButton, NTag, useMessage } from 'naive-ui'
import { Copy, GitBranch, Link2 } from 'lucide-vue-next'
import type { ProjectDetail } from '../../../../../../shared/dto/projects'
import { HEALTH_TONES, typeKey } from '../../labels'

const props = defineProps<{ project: ProjectDetail }>()
const { t } = useI18n()
const message = useMessage()

async function copyPath(): Promise<void> {
  await navigator.clipboard.writeText(props.project.path)
  message.success(t('projects.toast.copied'))
}
</script>

<template>
  <span class="meta">
    <span class="meta__kind">{{ t(typeKey(project.type)) }}</span>
    <span class="meta__sep" aria-hidden="true">{{ '·' }}</span>
    <span class="meta__item">{{ t(`projects.location.${project.location}`) }}</span>
    <NTag
      v-if="project.health !== 'ok'"
      size="small"
      :bordered="false"
      :type="HEALTH_TONES[project.health]"
    >
      {{ t(`projects.health.${project.health}`) }}
    </NTag>
    <span v-if="project.git?.isRepo" class="meta__item">
      <GitBranch :size="13" />
      <span class="mono nw-selectable">{{
        project.git.branch ?? t('projects.list.noBranch')
      }}</span>
    </span>
    <span v-if="project.componentIds.length" class="meta__item">
      <Link2 :size="13" />
      <span class="mono nw-selectable">{{ project.componentIds.join(' · ') }}</span>
    </span>
    <span class="meta__item path" :title="project.path">
      <span class="mono ellipsis">{{ project.path }}</span>
      <NButton text size="tiny" :aria-label="t('projects.actions.copyPath')" @click="copyPath">
        <template #icon><Copy :size="13" /></template>
      </NButton>
    </span>
  </span>
</template>

<style scoped>
.meta {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2) var(--nw-sp-2);
  min-width: 0;
}

.meta__kind {
  color: var(--nw-text-2);
  font-weight: 500;
}

.meta__sep {
  color: var(--nw-text-3);
}

.meta__item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  color: var(--nw-text-3);
}

.path {
  max-width: 460px;
}

.mono {
  font-family: var(--nw-mono);
}

.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
