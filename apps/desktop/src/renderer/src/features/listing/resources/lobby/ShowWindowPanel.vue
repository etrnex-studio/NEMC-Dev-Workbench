<script setup lang="ts">
/** 橱窗编辑：分类筛选、商品排序、保存、更新橱窗（现在或定时）、批量下架（docs/internal/platform/features/pe-resources.md 二 §4）。 */
import { computed, h, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, NSelect, NTooltip, type DataTableColumns } from 'naive-ui'
import { Info } from 'lucide-vue-next'
import type { GoodsGroup, GoodsRow } from '../../../../../../shared/dto/resources'
import ScheduleOnlineDialog from '../../../../domains/listing/dialogs/ScheduleOnlineDialog.vue'
import { formatDateTimeMin } from '../../../../lib/date-format'
import { useGoodsLabels } from './goods-labels'
import GroupEditorDialog from './GroupEditorDialog.vue'
import { useShowWindow, useShowWindowActions } from './use-show-window'
import { tableScrollX } from '../../../../components/base/table-width'

const props = defineProps<{ lobbyId: string; groups: readonly GoodsGroup[] }>()
const emit = defineEmits<{ groupsSaved: [groups: GoodsGroup[]] }>()
const { t } = useI18n()
const labels = useGoodsLabels()
const state = useShowWindow(
  () => props.lobbyId,
  () => props.groups
)
const actions = useShowWindowActions(() => props.lobbyId, state)
const editingGroups = ref(false)
const publishing = ref(false)

const groupOptions = computed(() => props.groups.map((g) => ({ label: g.name, value: g.id })))

function orderCell(row: GoodsRow) {
  const options = state.visible.value.map((_, i) => ({ label: String(i + 1), value: i + 1 }))
  const position = state.visible.value.findIndex((g) => g.id === row.id) + 1
  return h(NSelect, {
    size: 'small',
    value: position,
    options,
    style: { width: '80px' },
    'onUpdate:value': (value: number) => state.move(row, value)
  })
}

const columns = computed<DataTableColumns<GoodsRow>>(() => [
  { type: 'selection' },
  {
    title: t('resources.lobby.show.image'),
    key: 'image',
    width: 90,
    render: (r) => (r.imageUrl ? h('img', { src: r.imageUrl, alt: '', class: 'thumb' }) : null)
  },
  { title: t('resources.lobby.show.order'), key: 'order', width: 110, render: orderCell },
  {
    title: t('resources.lobby.show.name'),
    key: 'name',
    minWidth: 200,
    render: (r) => `${r.name} (${r.id})`
  },
  {
    title: t('resources.lobby.show.groupColumn'),
    key: 'groupId',
    minWidth: 100,
    render: (r) => labels.groupName(props.groups, r.groupId)
  },
  {
    title: t('resources.lobby.show.price'),
    key: 'price',
    minWidth: 120,
    sorter: (a, b) => a.price - b.price,
    render: (r) => labels.price(r)
  }
])

async function onPublish(at: number | null): Promise<void> {
  if (await actions.publish(at)) publishing.value = false
}

function onGroupsSaved(groups: GoodsGroup[]): void {
  editingGroups.value = false
  emit('groupsSaved', groups)
  void state.window.load()
}

onMounted(() => void state.window.load())
</script>

<template>
  <NCard class="panel nw-rise" :style="{ '--i': 0 }">
    <div class="toolbar">
      <div class="toolbar__left">
        <span>{{ t('resources.lobby.show.group') }}</span>
        <NSelect
          v-model:value="state.groupId.value"
          :options="groupOptions"
          size="small"
          class="toolbar__select"
        />
        <NButton size="small" @click="editingGroups = true">{{
          t('resources.lobby.show.editGroups')
        }}</NButton>
        <NButton size="small" :disabled="actions.busy.value" @click="actions.offline">{{
          t('resources.lobby.show.offline')
        }}</NButton>
        <NButton
          v-if="state.appointAt.value === null"
          size="small"
          :disabled="actions.busy.value"
          @click="publishing = true"
          >{{ t('resources.lobby.show.update') }}</NButton
        >
        <span v-else class="toolbar__scheduled">
          <NButton size="small" :disabled="actions.busy.value" @click="actions.cancelSchedule">{{
            t('resources.lobby.show.cancelSchedule')
          }}</NButton>
          <NTooltip>
            <template #trigger><Info :size="14" class="toolbar__info" /></template>
            {{
              t('resources.common.scheduledAt', { time: formatDateTimeMin(state.appointAt.value) })
            }}
          </NTooltip>
        </span>
      </div>
      <NButton type="primary" size="small" :loading="actions.busy.value" @click="actions.save">{{
        t('resources.lobby.show.saveSubmit')
      }}</NButton>
    </div>
    <NDataTable
      v-model:checked-row-keys="state.checked.value"
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="state.visible.value"
      :loading="state.window.loading.value"
      :row-key="(r: GoodsRow) => r.id"
      size="small"
    />
    <GroupEditorDialog
      :show="editingGroups"
      :lobby-id="lobbyId"
      :groups="groups"
      @close="editingGroups = false"
      @saved="onGroupsSaved"
    />
    <ScheduleOnlineDialog
      :name="publishing ? t('resources.lobby.show.dialogName') : null"
      :busy="actions.busy.value"
      @close="publishing = false"
      @confirm="onPublish"
    />
  </NCard>
</template>

<style scoped>
.panel :deep(.n-card-content) {
  display: grid;
  gap: var(--nw-sp-3);
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  flex-wrap: wrap;
}

.toolbar__left {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  flex-wrap: wrap;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.toolbar__select {
  width: 160px;
}

.toolbar__scheduled {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-1);
}

.toolbar__info {
  color: var(--nw-text-3);
  cursor: help;
}

:deep(.thumb) {
  width: 48px;
  height: 48px;
  object-fit: cover;
  border-radius: var(--nw-radius-sm);
}
</style>
