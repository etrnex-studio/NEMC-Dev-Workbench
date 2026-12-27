<script setup lang="ts">
/** 开发者平台：组件 ID、平台版本与本地版本、畅玩计划；没有绑定时说明绑定的作用。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowRight, Box } from 'lucide-vue-next'
import type { ProjectCard } from '../../../../../../shared/dto/projects'
import StatusDot from '../../../../components/base/StatusDot.vue'
import { useWorkspace } from '../../composables/use-workspace'
import { newerVersion, platformOf } from '../../project-platform'
import MarqueeText from '../../../../components/base/MarqueeText.vue'
import InspectorSection from './InspectorSection.vue'

const props = defineProps<{ project: ProjectCard }>()
const { t } = useI18n()
const ws = useWorkspace()

const componentId = computed(() => props.project.componentIds[0] ?? null)
const info = computed(() => platformOf(props.project, ws.platform.value))
const updated = computed(() =>
  Boolean(
    info.value?.version &&
    props.project.version &&
    newerVersion(props.project.version, info.value.version)
  )
)
</script>

<template>
  <InspectorSection :title="t('projects.inspector.platform')">
    <template #icon><Box :size="14" /></template>
    <dl v-if="componentId" class="desc">
      <dt>{{ t('projects.inspector.componentId') }}</dt>
      <dd><MarqueeText class="mono" :text="project.componentIds.join(' · ')" /></dd>
      <dt>{{ t('projects.inspector.version') }}</dt>
      <dd>
        <template v-if="info">
          <span class="mono nowrap" :class="{ muted: updated }">{{ info.version || '-' }}</span>
          <template v-if="updated">
            <ArrowRight :size="12" class="muted nowrap" />
            <span class="mono new nowrap">{{ project.version }}</span>
          </template>
        </template>
        <span v-else class="muted nowrap">{{ t('projects.card.statusUnknown') }}</span>
      </dd>
      <dt>{{ t('projects.inspector.playPlan') }}</dt>
      <dd>
        <span v-if="info?.playPlan" class="joined">
          <StatusDot tone="success" />
          {{ t('projects.inspector.joined') }}
        </span>
        <span v-else class="muted">{{ t('projects.inspector.notJoined') }}</span>
      </dd>
    </dl>
    <p v-else class="muted">{{ t('projects.inspector.unboundHint') }}</p>
  </InspectorSection>
</template>

<style scoped>
.desc {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  align-items: center;
  gap: 9px 12px;
  margin: 0;
}

.desc dt {
  color: var(--nw-text-3);
  white-space: nowrap;
}

.desc dd {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  margin: 0;
}

.mono {
  font-family: var(--nw-mono);
}

.nowrap {
  flex: none;
  white-space: nowrap;
}

.new {
  color: var(--nw-success);
  font-weight: 600;
}

.joined {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--nw-text-2);
}

.muted {
  margin: 0;
  color: var(--nw-text-3);
}
</style>
