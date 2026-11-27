<script setup lang="ts">
/** 分类编辑：拖动排序、改名、添加与删除；确认后由主进程依次改名、新增、删除并保存排序。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, useMessage } from 'naive-ui'
import { GripVertical, Plus, X } from 'lucide-vue-next'
import type { GoodsGroup } from '../../../../../../shared/dto/resources'
import AppDialog from '../../../../components/base/AppDialog.vue'
import { useRequest } from '../../../../composables/use-request'
import { useConfirm } from '../../../../composables/use-confirm'
import { lobbyApi } from '../resources-api'

interface Row {
  key: number
  id: string | null
  name: string
}

const props = defineProps<{ show: boolean; lobbyId: string; groups: readonly GoodsGroup[] }>()
const emit = defineEmits<{ close: []; saved: [groups: GoodsGroup[]] }>()
const { t } = useI18n()
const message = useMessage()
const { run } = useRequest()
const confirm = useConfirm()
const rows = ref<Row[]>([])
const dragging = ref<number | null>(null)
const busy = ref(false)
let seq = 0

watch(
  () => props.show,
  (show) => {
    if (show) rows.value = props.groups.map((g) => ({ key: seq++, id: g.id, name: g.name }))
  },
  { immediate: true }
)

const add = () => rows.value.push({ key: seq++, id: null, name: '' })
const remove = (index: number) => rows.value.splice(index, 1)

function drop(index: number): void {
  const from = dragging.value
  dragging.value = null
  if (from === null || from === index) return
  const [moved] = rows.value.splice(from, 1)
  if (moved) rows.value.splice(index, 0, moved)
}

async function submit(): Promise<void> {
  if (rows.value.some((r) => !r.name.trim()))
    return void message.error(t('resources.lobby.groups.required'))
  const kept = new Set(rows.value.map((r) => r.id))
  const removed = props.groups.some((g) => !kept.has(g.id))
  if (removed && !(await confirm({ content: t('resources.lobby.groups.removeConfirm') }))) return
  busy.value = true
  try {
    const drafts = rows.value.map((r) => ({ id: r.id, name: r.name.trim() }))
    const saved = await run(
      () => lobbyApi.saveGroups(props.lobbyId, drafts),
      t('resources.common.done')
    )
    if (saved) emit('saved', saved)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('resources.lobby.groups.title')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <div class="groups">
      <p class="groups__tip">{{ t('resources.lobby.groups.tip') }}</p>
      <TransitionGroup name="nw-fade" tag="ul" class="groups__list">
        <li
          v-for="(row, index) in rows"
          :key="row.key"
          class="groups__row"
          :class="{ 'is-dragging': dragging === index }"
          draggable="true"
          @dragstart="dragging = index"
          @dragend="dragging = null"
          @dragover.prevent
          @drop.prevent="drop(index)"
        >
          <GripVertical :size="16" class="groups__grip" />
          <NInput
            v-model:value="row.name"
            :maxlength="16"
            show-count
            :placeholder="t('resources.lobby.groups.placeholder')"
            :status="row.name.trim() ? undefined : 'error'"
          />
          <NButton quaternary circle size="small" @click="remove(index)">
            <template #icon><X :size="14" /></template>
          </NButton>
        </li>
      </TransitionGroup>
      <NButton dashed block @click="add">
        <template #icon><Plus :size="14" /></template>
        {{ t('resources.lobby.groups.add') }}
      </NButton>
    </div>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('resources.common.cancel') }}</NButton>
        <NButton type="primary" :loading="busy" @click="submit">{{
          t('resources.common.confirm')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.groups {
  display: grid;
  gap: var(--nw-sp-3);
}

.groups__tip {
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.groups__list {
  display: grid;
  gap: var(--nw-sp-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.groups__row {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-1);
  border-radius: var(--nw-radius-sm);
  transition: background-color var(--nw-dur) var(--nw-ease);
}

.groups__row:hover,
.groups__row.is-dragging {
  background: var(--nw-bg-strong);
}

.groups__grip {
  flex: none;
  cursor: grab;
  color: var(--nw-text-3);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
