<script setup lang="ts">
/** 信息：基本信息、世界（世界类项目）、包与版本、前置模组、封面与背景、远程仓库，自上而下排列；各板块单独保存。 */
import { computed } from 'vue'
import { isWorldType } from '@workbench/shared'
import type { ProjectDetail } from '../../../../../../../shared/dto/projects'
import AppearanceCard from './AppearanceCard.vue'
import BasicInfoCard from './BasicInfoCard.vue'
import PacksInfoCard from './PacksInfoCard.vue'
import RelationsCard from '../RelationsCard.vue'
import RemoteCard from './RemoteCard.vue'
import WorldCard from '../WorldCard.vue'

const props = defineProps<{ project: ProjectDetail; initializing: boolean }>()
const emit = defineEmits<{ changed: [detail: ProjectDetail]; init: [] }>()
const changed = (next: ProjectDetail) => emit('changed', next)
// 板块按类型档案组合：世界类项目多一块世界
const world = computed(() => isWorldType(props.project.type))
</script>

<template>
  <div class="info">
    <BasicInfoCard class="nw-rise" :style="{ '--i': 0 }" :project="project" @changed="changed" />
    <WorldCard
      v-if="world"
      class="nw-rise"
      :style="{ '--i': 1 }"
      :project="project"
      @changed="changed"
    />
    <PacksInfoCard
      class="nw-rise"
      :style="{ '--i': world ? 2 : 1 }"
      :project="project"
      @changed="changed"
    />
    <RelationsCard
      class="nw-rise"
      :style="{ '--i': world ? 3 : 2 }"
      :project="project"
      @changed="changed"
    />
    <AppearanceCard
      class="nw-rise"
      :style="{ '--i': world ? 4 : 3 }"
      :project="project"
      @changed="changed"
    />
    <RemoteCard
      class="nw-rise"
      :style="{ '--i': world ? 5 : 4 }"
      :project="project"
      :initializing="initializing"
      @changed="changed"
      @init="emit('init')"
    />
  </div>
</template>

<style scoped>
.info {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-4);
}
</style>
