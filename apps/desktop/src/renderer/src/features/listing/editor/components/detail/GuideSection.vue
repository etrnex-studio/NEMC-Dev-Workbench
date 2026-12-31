<script setup lang="ts">
/**
 * 模组攻略（最多 5 篇）：已有组件的增删改立即调用接口生效，不随保存提交；
 * 新建组件只写入本地列表，随保存一起提交。
 */
import { computed, h, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NTag, type DataTableColumns } from 'naive-ui'
import { Plus } from 'lucide-vue-next'
import { useRequest } from '../../../../../composables/use-request'
import { useConfirm } from '../../../../../composables/use-confirm'
import { useEditorState } from '../../composables/use-editor-state'
import { editorApi } from '../../editor-api'
import type { GuideRow } from '../../../../../../../shared/editor'
import GuideDialog, { type GuideDraftValue } from './GuideDialog.vue'
import { tableScrollX } from '../../../../../components/base/table-width'

const MAX_GUIDES = 5
const STATUS = ['init', 'reviewing', 'accept', 'online', 'hide']

const { t } = useI18n()
const { run } = useRequest()
const confirm = useConfirm()
const { env, form } = useEditorState()
const remote = env.item !== null
const busy = ref(false)
const editing = ref<{ row: GuideRow | null; value: GuideDraftValue; isNew: boolean } | null>(null)
let seq = 0

const full = computed(() => form.guides.length >= MAX_GUIDES)
const statusText = (status: string) =>
  t(`editor.guide.status.${STATUS.includes(status) ? status : 'init'}`)

function create(): void {
  editing.value = { row: null, value: { title: '', html: '' }, isNew: true }
}

async function edit(row: GuideRow): Promise<void> {
  if (!remote || !env.item) {
    editing.value = {
      row,
      value: { title: row.title, html: row.html ?? '' },
      isNew: false
    }
    return
  }
  const guide = await run(() => editorApi.guide(env.item?.itemId ?? '', row.id))
  if (guide) editing.value = { row, value: { title: guide.title, html: guide.html }, isNew: false }
}

async function saveRemote(row: GuideRow | null, value: GuideDraftValue): Promise<boolean> {
  const itemId = env.item?.itemId ?? ''
  busy.value = true
  const saved = await run(
    () => editorApi.saveGuide({ itemId, guideId: row?.id ?? null, ...value }),
    t('editor.guide.saved')
  )
  busy.value = false
  if (!saved) return false
  const next: GuideRow = {
    id: saved.guideId,
    status: row?.status ?? 'init',
    title: value.title,
    html: null
  }
  form.guides = row ? form.guides.map((g) => (g.id === row.id ? next : g)) : [...form.guides, next]
  return true
}

async function onConfirm(value: GuideDraftValue): Promise<void> {
  const target = editing.value
  if (!target) return
  if (remote) {
    if (await saveRemote(target.row, value)) editing.value = null
    return
  }
  const row: GuideRow = {
    id: target.row?.id ?? `${Date.now()}-${(seq += 1)}`,
    status: 'init',
    ...value
  }
  form.guides = target.row
    ? form.guides.map((g) => (g.id === row.id ? row : g))
    : [...form.guides, row]
  editing.value = null
}

async function remove(row: GuideRow): Promise<void> {
  if (!remote) return void (form.guides = form.guides.filter((g) => g.id !== row.id))
  if (!(await confirm({ content: t('editor.guide.removeConfirm', { title: row.title }) }))) return
  const removed = await run(
    () => editorApi.removeGuide(env.item?.itemId ?? '', row.id),
    t('editor.guide.removed')
  )
  if (removed !== undefined) form.guides = form.guides.filter((g) => g.id !== row.id)
}

const columns = computed<DataTableColumns<GuideRow>>(() => [
  {
    title: t('editor.guide.colStatus'),
    key: 'status',
    width: 120,
    render: (row) => h(NTag, { bordered: false, size: 'small' }, () => statusText(row.status))
  },
  { title: t('editor.guide.colTitle'), key: 'title' },
  {
    title: t('editor.guide.colActions'),
    key: 'actions',
    width: 140,
    render: (row) => [
      h(NButton, { text: true, type: 'primary', onClick: () => edit(row) }, () =>
        t('editor.guide.edit')
      ),
      h(
        NButton,
        { text: true, type: 'error', style: 'margin-left: 12px', onClick: () => remove(row) },
        () => t('editor.guide.remove')
      )
    ]
  }
])
</script>

<template>
  <div class="guides">
    <div class="guides__bar">
      <span class="guides__hint">{{
        t(remote ? 'editor.guide.hintRemote' : 'editor.guide.hintLocal')
      }}</span>
      <NButton size="small" :disabled="full" @click="create">
        <template #icon><Plus :size="14" /></template>
        {{ t('editor.guide.create') }}
      </NButton>
    </div>
    <NDataTable
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="form.guides"
      :row-key="(row: GuideRow) => row.id"
      size="small"
      :bordered="false"
    >
      <template #empty>
        <span class="guides__empty">{{ t('editor.guide.empty') }}</span>
      </template>
    </NDataTable>
    <GuideDialog :target="editing" :busy="busy" @close="editing = null" @confirm="onConfirm" />
  </div>
</template>

<style scoped>
.guides {
  display: grid;
  gap: var(--nw-sp-3);
}

.guides__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}

.guides__hint,
.guides__empty {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
</style>
