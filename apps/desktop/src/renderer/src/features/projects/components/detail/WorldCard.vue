<script setup lang="ts">
/**
 * 世界（地图与联机大厅）：信息页可编辑 level.dat 与 levelname.txt、世界图标与包列表，各项单独保存；
 * readonly 用于概览：只列出摘要，编辑入口跳到信息页。还没有世界时两处都可以创建世界。
 */
import { computed, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NForm } from 'naive-ui'
import { ListRestart, Pencil, Plus } from 'lucide-vue-next'
import type { ProjectDetail, WorldSettingsInput } from '../../../../../../shared/dto/projects'
import CardTitle from '../../../../components/base/CardTitle.vue'
import { useProjectWorld } from '../../composables/use-project-world'
import CreateWorldDialog from './world/CreateWorldDialog.vue'
import WorldFacts from './world/WorldFacts.vue'
import WorldForm from './world/WorldForm.vue'
import WorldSummary from './world/WorldSummary.vue'

const props = defineProps<{ project: ProjectDetail; readonly?: boolean }>()
const emit = defineEmits<{ changed: [detail: ProjectDetail]; edit: [] }>()
const { t } = useI18n()
const world = useProjectWorld(toRef(props, 'project'), (next) => emit('changed', next))
const creating = ref(false)

const info = computed(() => props.project.world)
const present = computed(() => info.value !== null && info.value.path !== null)

async function create(settings: WorldSettingsInput): Promise<void> {
  if (await world.create(settings)) creating.value = false
}
</script>

<template>
  <NCard :size="readonly ? 'small' : undefined">
    <template #header>
      <CardTitle
        :title="t('projects.info.world.title')"
        :help="readonly ? undefined : t('projects.info.world.help')"
      />
    </template>
    <template v-if="present" #header-extra>
      <NButton v-if="readonly" size="small" text class="edit-link" @click="emit('edit')">
        <template #icon><Pencil :size="12" /></template>
        {{ t('projects.info.world.edit') }}
      </NButton>
      <div v-else class="actions">
        <NButton
          size="small"
          quaternary
          :disabled="world.saving.value"
          :title="t('projects.info.world.syncHint')"
          @click="world.syncLists"
        >
          <template #icon><ListRestart :size="14" /></template>
          {{ t('projects.info.packs.syncLists') }}
        </NButton>
        <NButton
          size="small"
          quaternary
          :disabled="!world.change.value || world.saving.value"
          @click="world.reset"
        >
          {{ t('projects.info.revert') }}
        </NButton>
        <NButton
          size="small"
          :type="world.change.value ? 'primary' : 'default'"
          :disabled="!world.change.value || !world.valid.value"
          :loading="world.saving.value"
          @click="world.submit"
        >
          {{ t('projects.info.save') }}
        </NButton>
      </div>
    </template>
    <div v-if="!info || !present" class="missing">
      <span class="muted">{{ t('projects.info.world.missing') }}</span>
      <NButton size="small" type="primary" @click="creating = true">
        <template #icon><Plus :size="14" /></template>
        {{ t('projects.info.world.create') }}
      </NButton>
    </div>
    <WorldSummary v-else-if="readonly" :world="info" />
    <NForm v-else label-placement="left" label-width="auto" label-align="left" class="editor">
      <WorldForm v-if="info.level" v-model="world.form" :never-entered="info.neverEntered" />
      <NAlert v-else type="warning" :show-icon="false">
        {{ t('projects.info.world.levelDatLocked') }}
      </NAlert>
      <WorldFacts
        class="facts"
        :world="info"
        :busy="world.saving.value"
        @icon="world.setIcon"
        @remove-entry="world.removeEntry"
      />
    </NForm>
    <CreateWorldDialog
      :show="creating"
      :busy="world.saving.value"
      :packs="project.packs"
      @close="creating = false"
      @submit="create"
    />
  </NCard>
</template>

<style scoped>
.actions {
  display: flex;
  gap: var(--nw-sp-2);
}

.missing {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}

.muted {
  color: var(--nw-text-3);
}

.edit-link {
  color: var(--nw-text-3);
}

.edit-link:hover {
  color: var(--nw-text);
}

/* 设置与世界信息共用一列标签，宽度取最长的标签 */
.editor {
  display: grid;
  gap: var(--nw-sp-3);
}

/* 只读的世界信息与上面的设置之间多空一段 */
.facts {
  margin-top: var(--nw-sp-4);
}
</style>
