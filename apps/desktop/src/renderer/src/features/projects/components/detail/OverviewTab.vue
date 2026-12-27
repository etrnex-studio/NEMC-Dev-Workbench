<script setup lang="ts">
/** 概览：本地仓库、世界（世界类项目）、包、前置模组（世界与前置只读，编辑在信息页）、平台关联与测试数据的存储，单列自上而下。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard } from 'naive-ui'
import { isWorldType } from '@workbench/shared'
import type { ProjectDetail } from '../../../../../../shared/dto/projects'
import type { DetailAction } from '../../composables/use-project-detail'
import GitCard from './GitCard.vue'
import PacksCard from './PacksCard.vue'
import RelationsCard from './RelationsCard.vue'
import StorageCard from './StorageCard.vue'
import WorldCard from './WorldCard.vue'

const props = defineProps<{ project: ProjectDetail; busy: DetailAction | null }>()
const emit = defineEmits<{
  init: []
  commit: []
  push: []
  publish: []
  platform: []
  info: []
  changed: [detail: ProjectDetail]
}>()
const { t } = useI18n()
// 板块按类型档案组合：世界类项目多一块世界
const world = computed(() => isWorldType(props.project.type))
</script>

<template>
  <div class="overview">
    <GitCard
      class="nw-rise"
      :project="project"
      :busy="busy"
      @init="emit('init')"
      @commit="emit('commit')"
      @push="emit('push')"
      @publish="emit('publish')"
    />
    <WorldCard
      v-if="world"
      class="nw-rise"
      :style="{ '--i': 1 }"
      :project="project"
      readonly
      @changed="(next: ProjectDetail) => emit('changed', next)"
      @edit="emit('info')"
    />
    <PacksCard class="nw-rise" :style="{ '--i': world ? 2 : 1 }" :packs="project.packs" />
    <RelationsCard
      class="nw-rise"
      :style="{ '--i': world ? 3 : 2 }"
      :project="project"
      readonly
      @changed="(next: ProjectDetail) => emit('changed', next)"
      @edit="emit('info')"
    />
    <NCard size="small" class="nw-rise platform" :style="{ '--i': world ? 4 : 3 }">
      <div class="platform__row">
        <span>
          {{
            project.bindingCount > 0
              ? t('projects.detail.bindingsSummary', { n: project.bindingCount })
              : t('projects.detail.bindings.empty')
          }}
        </span>
        <NButton size="small" text class="platform__link" @click="emit('platform')">
          {{ t('projects.detail.toPlatform') }}
        </NButton>
      </div>
    </NCard>
    <StorageCard class="nw-rise" :style="{ '--i': world ? 5 : 4 }" :project-id="project.id" />
  </div>
</template>

<style scoped>
.overview {
  display: grid;
  gap: var(--nw-sp-3);
}

.platform__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  color: var(--nw-text-2);
}

.platform__link {
  color: var(--nw-text-3);
}

.platform__link:hover {
  color: var(--nw-text);
}
</style>
