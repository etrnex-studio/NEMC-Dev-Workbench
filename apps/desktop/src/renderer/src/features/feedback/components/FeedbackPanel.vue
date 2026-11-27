<script setup lang="ts">
/** 玩家反馈管理（docs/internal/platform/features/feedback-messages.md §4.2、§4.3）。 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NDataTable,
  NDatePicker,
  NInput,
  NSelect,
  type DataTableSortState
} from 'naive-ui'
import type {
  CommunitySortOrder,
  PlayerFeedback,
  PlayerFeedbackQuery
} from '../../../../../shared/dto/community'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useRequest } from '../../../composables/use-request'
import { useFeedbackColumns, useFeedbackText } from '../composables/use-feedback-columns'
import { tableScrollX } from '../../../components/base/table-width'
import { useLogAction } from '../composables/use-log-action'
import { PAGE_SIZE, usePagedList } from '../composables/use-paged-list'
import { useRowSelection } from '../composables/use-row-selection'
import type { DetailModel } from '../detail-model'
import { feedbackApi } from '../feedback-api'
import { formatDateTimeSec } from '../../../lib/date-format'
import { toDateRange } from '../feedback-format'
import DetailSide from './DetailSide.vue'
import SideSplit from './SideSplit.vue'
import ImagePreviewDialog from './ImagePreviewDialog.vue'

const props = defineProps<{ techServer: boolean }>()
const { t } = useI18n()
const { run } = useRequest()
const text = useFeedbackText()

const filters = reactive({
  keyword: '',
  types: [] as number[],
  replyCount: null as number | null,
  range: null as [number, number] | null,
  server: 'formal' as 'formal' | 'tech'
})
const order = ref<CommunitySortOrder | null>(null)
const preview = ref<{ images: readonly string[]; index: number } | null>(null)

const query = (start: number, span: number): PlayerFeedbackQuery => ({
  start,
  span,
  keyword: filters.keyword,
  types: [...filters.types],
  replyCount: filters.replyCount,
  dateRange: toDateRange(filters.range),
  techServer: props.techServer && filters.server === 'tech',
  order: order.value
})
const list = usePagedList((start, span) => feedbackApi.feedbacks(query(start, span)))
const { openLog } = useLogAction(list.reload)
const selection = useRowSelection(list.rows, (r: PlayerFeedback) => r.id, [
  'itemName',
  'type',
  'content',
  'reply'
])

const typeOptions = computed(() =>
  [0, 1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: t(`community.feedback.types.${n}`) }))
)
const replyOptions = computed(() =>
  [0, 1, 2].map((n) => ({ value: n, label: t(`community.feedback.replyCount.${n}`) }))
)
const serverOptions = computed(() => [
  { value: 'formal', label: t('community.feedback.server.formal') },
  { value: 'tech', label: t('community.feedback.server.tech') }
])

function sort(state: DataTableSortState | DataTableSortState[] | null): void {
  const s = Array.isArray(state) ? state[0] : state
  order.value = s?.order === 'ascend' ? 'asc' : s?.order === 'descend' ? 'desc' : null
  list.search()
}

function logAction(row: PlayerFeedback): DetailModel['actions'] {
  if (!row.hasLog) return []
  const label = row.logUrl ? 'community.feedback.downloadLog' : 'community.feedback.generateLog'
  return [{ label: t(label), run: () => void openLog(row) }]
}

/** 侧栏：反馈者、时间、类型、内容与图片、已有的回复；可以回复时底部是回复框（可以再回复一次）。 */
function detailOf(row: PlayerFeedback): DetailModel {
  const d = (key: string) => t(`community.feedback.dialog.${key}`)
  return {
    key: row.id,
    title: row.itemName || row.itemId,
    author: row.nickname,
    authorNote: '',
    time: formatDateTimeSec(row.createdAt),
    stars: null,
    chips: row.type ? [row.type] : [],
    content: text(row),
    images: row.images,
    fields: [{ label: d('itemId'), value: row.itemId }],
    replies: row.reply ? [row.reply] : [],
    actions: logAction(row),
    reply: row.replyClosed
      ? null
      : {
          placeholder: t(row.reply ? 'community.detail.replyAgainTo' : 'community.detail.replyTo', {
            name: row.nickname || '-'
          }),
          hint: d('hint'),
          max: 500,
          submitText: d('submit'),
          submit: async (content) =>
            (await run(
              () => feedbackApi.replyFeedback(row.id, content),
              t('community.reply.submitted')
            )) !== undefined
        }
  }
}

const detail = computed(() => (selection.current.value ? detailOf(selection.current.value) : null))
const columns = useFeedbackColumns({
  order,
  image: (images, index) => (preview.value = { images, index })
})
const shownColumns = computed(() => selection.columnsFor(columns.value))

function exportAll(): void {
  void run(
    () => feedbackApi.exportList({ kind: 'feedback', query: query(0, PAGE_SIZE) }),
    t('community.common.exported')
  )
}

onMounted(list.search)
</script>

<template>
  <div class="panel">
    <div class="panel__filters nw-rise">
      <NInput
        v-model:value="filters.keyword"
        size="small"
        clearable
        class="panel__keyword"
        :placeholder="t('community.feedback.keyword')"
        @keyup.enter="list.search"
        @clear="list.search"
      />
      <NSelect
        v-model:value="filters.types"
        multiple
        clearable
        size="small"
        max-tag-count="responsive"
        class="panel__wide"
        :options="typeOptions"
        :placeholder="t('community.feedback.typePlaceholder')"
        @update:value="list.search"
      />
      <NSelect
        v-model:value="filters.replyCount"
        clearable
        size="small"
        class="panel__narrow"
        :options="replyOptions"
        :placeholder="t('community.feedback.replyAll')"
        @update:value="list.search"
      />
      <NDatePicker
        v-model:value="filters.range"
        type="daterange"
        clearable
        size="small"
        @update:value="list.search"
      />
      <NSelect
        v-if="techServer"
        v-model:value="filters.server"
        size="small"
        class="panel__narrow"
        :options="serverOptions"
        @update:value="list.search"
      />
      <NButton size="small" type="primary" @click="list.search">{{
        t('community.common.search')
      }}</NButton>
      <span class="panel__spacer" />
      <NButton size="small" :title="t('community.feedback.exportHint')" @click="exportAll">{{
        t('community.feedback.exportAll')
      }}</NButton>
    </div>
    <SideSplit :open="detail !== null" :content-key="selection.key.value">
      <NDataTable
        remote
        size="small"
        :columns="shownColumns"
        :scroll-x="tableScrollX(shownColumns)"
        :data="list.rows.value"
        :loading="list.loading.value"
        :row-key="(r: PlayerFeedback) => r.id"
        :row-props="selection.rowProps"
        :pagination="list.pagination.value"
        @update:sorter="sort"
      >
        <template #empty>
          <EmptyState :title="t('community.feedback.empty')" />
        </template>
      </NDataTable>
      <template #side>
        <DetailSide
          v-if="detail"
          :detail="detail"
          @close="selection.close"
          @done="list.reload"
          @image="(images, index) => (preview = { images, index })"
          @link="feedbackApi.openExternal"
        />
      </template>
    </SideSplit>
    <ImagePreviewDialog :preview="preview" @close="preview = null" />
  </div>
</template>

<style scoped src="./panel.css"></style>
