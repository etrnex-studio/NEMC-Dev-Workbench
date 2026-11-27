<script setup lang="ts">
/** 评论管理与评论回复（docs/internal/platform/features/feedback-messages.md §4.5）。 */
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
  PlayerComment,
  PlayerCommentQuery
} from '../../../../../shared/dto/community'
import EmptyState from '../../../components/base/EmptyState.vue'
import { useRequest } from '../../../composables/use-request'
import { tableScrollX } from '../../../components/base/table-width'
import { COMMENT_TAGS, useCommentColumns, useCommentTag } from '../composables/use-comment-columns'
import { useLogAction } from '../composables/use-log-action'
import { PAGE_SIZE, usePagedList } from '../composables/use-paged-list'
import { useRowSelection } from '../composables/use-row-selection'
import type { DetailModel } from '../detail-model'
import { feedbackApi } from '../feedback-api'
import { formatDateTimeSec } from '../../../lib/date-format'
import { toDateRange } from '../feedback-format'
import DetailSide from './DetailSide.vue'
import SideSplit from './SideSplit.vue'

const { t } = useI18n()
const { run } = useRequest()
const tagText = useCommentTag()

const filters = reactive({
  keyword: '',
  tags: [] as number[],
  replied: null as 'yes' | 'no' | null,
  range: null as [number, number] | null
})
const order = ref<CommunitySortOrder | null>(null)

const query = (start: number, span: number): PlayerCommentQuery => ({
  start,
  span,
  keyword: filters.keyword,
  tags: [...filters.tags],
  replied: filters.replied === null ? null : filters.replied === 'yes',
  dateRange: toDateRange(filters.range),
  order: order.value
})
const list = usePagedList((start, span) => feedbackApi.comments(query(start, span)))
const { openLog } = useLogAction(list.reload)
const selection = useRowSelection(list.rows, (r: PlayerComment) => r.id, [
  'itemName',
  'content',
  'stars',
  'replied'
])

const tagOptions = computed(() =>
  COMMENT_TAGS.map((n) => ({ value: n, label: t(`community.comment.tags.${n}`) }))
)
const repliedOptions = computed(() => [
  { value: 'no', label: t('community.comment.unreplied') },
  { value: 'yes', label: t('community.comment.replied') }
])

function sort(state: DataTableSortState | DataTableSortState[] | null): void {
  const s = Array.isArray(state) ? state[0] : state
  order.value = s?.order === 'ascend' ? 'asc' : s?.order === 'descend' ? 'desc' : null
  list.search()
}

function logAction(row: PlayerComment): DetailModel['actions'] {
  if (!row.hasLog) return []
  const label = row.logUrl ? 'community.feedback.downloadLog' : 'community.feedback.generateLog'
  return [{ label: t(label), run: () => void openLog(row) }]
}

/** 侧栏：玩家、时间与星级、评论类型、内容与已有的回复；还没回复时底部可以回复（只能回复一次）。 */
function detailOf(row: PlayerComment): DetailModel {
  const d = (key: string) => t(`community.comment.dialog.${key}`)
  return {
    key: row.id,
    title: row.itemName || row.itemId,
    author: row.nickname,
    authorNote: row.playerUid ? t('community.detail.uid', { uid: row.playerUid }) : '',
    time: formatDateTimeSec(row.publishedAt),
    stars: row.stars,
    chips: [tagText(row.tag)],
    content: row.content,
    images: [],
    fields: [{ label: d('itemId'), value: row.itemId }],
    replies: row.reply ? [row.reply] : [],
    actions: logAction(row),
    reply: row.replied
      ? null
      : {
          placeholder: t('community.detail.replyTo', { name: row.nickname || '-' }),
          hint: d('hint'),
          max: 100,
          submitText: d('submit'),
          submit: async (content) =>
            (await run(
              () => feedbackApi.replyComment(row.id, content),
              t('community.reply.submitted')
            )) !== undefined
        }
  }
}

const detail = computed(() => (selection.current.value ? detailOf(selection.current.value) : null))
const columns = useCommentColumns(order)
const shownColumns = computed(() => selection.columnsFor(columns.value))

function exportAll(): void {
  void run(
    () => feedbackApi.exportList({ kind: 'comment', query: query(0, PAGE_SIZE) }),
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
        v-model:value="filters.tags"
        multiple
        clearable
        size="small"
        max-tag-count="responsive"
        class="panel__wide"
        :options="tagOptions"
        :placeholder="t('community.comment.tagPlaceholder')"
        @update:value="list.search"
      />
      <NSelect
        v-model:value="filters.replied"
        clearable
        size="small"
        class="panel__narrow"
        :options="repliedOptions"
        :placeholder="t('community.comment.repliedAll')"
        @update:value="list.search"
      />
      <NDatePicker
        v-model:value="filters.range"
        type="daterange"
        clearable
        size="small"
        @update:value="list.search"
      />
      <NButton size="small" type="primary" @click="list.search">{{
        t('community.common.search')
      }}</NButton>
      <span class="panel__spacer" />
      <NButton size="small" @click="exportAll">{{ t('community.comment.exportAll') }}</NButton>
    </div>
    <SideSplit :open="detail !== null" :content-key="selection.key.value">
      <NDataTable
        remote
        size="small"
        :columns="shownColumns"
        :scroll-x="tableScrollX(shownColumns)"
        :data="list.rows.value"
        :loading="list.loading.value"
        :row-key="(r: PlayerComment) => r.id"
        :row-props="selection.rowProps"
        :pagination="list.pagination.value"
        @update:sorter="sort"
      >
        <template #empty>
          <EmptyState :title="t('community.comment.empty')" />
        </template>
      </NDataTable>
      <template #side>
        <DetailSide
          v-if="detail"
          :detail="detail"
          @close="selection.close"
          @done="list.reload"
          @link="feedbackApi.openExternal"
        />
      </template>
    </SideSplit>
  </div>
</template>

<style scoped src="./panel.css"></style>
