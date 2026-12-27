import { computed, h, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTag, type DataTableColumns } from 'naive-ui'
import type { CommunitySortOrder, PlayerFeedback } from '../../../../../shared/dto/community'
import StatusDot from '../../../components/base/StatusDot.vue'
import ImageStrip from '../components/ImageStrip.vue'
import { formatDateTimeSec } from '../../../lib/date-format'

interface Handlers {
  readonly order: Ref<CommunitySortOrder | null>
  readonly image: (images: readonly string[], index: number) => void
}

export const sortState = (order: CommunitySortOrder | null): 'ascend' | 'descend' | false =>
  order === 'asc' ? 'ascend' : order === 'desc' ? 'descend' : false

export const itemCell = (name: string, id: string) =>
  h('div', { class: 'item-cell' }, [
    h('div', { class: 'item-cell__name', title: name }, name || '-'),
    h('div', { class: 'item-cell__id' }, id)
  ])

/** 回复状态单元格：已回复用静默语义圆点，未回复保留浅底警示胶囊。 */
export function replyStatusCell(replied: boolean, t: (key: string) => string) {
  if (!replied) {
    return h(NTag, { size: 'small', bordered: false, type: 'warning' }, () =>
      t('community.comment.unreplied')
    )
  }
  return h(
    'span',
    {
      style:
        'display:inline-flex;align-items:center;gap:6px;font-size:var(--nw-fs-xs);color:var(--nw-text-2);white-space:nowrap'
    },
    [h(StatusDot, { tone: 'success' }), t('community.comment.replied')]
  )
}

/** 组件冲突的内容展开成一行；其余反馈原样显示。 */
export function useFeedbackText() {
  const { t } = useI18n()
  return (row: PlayerFeedback): string => {
    const c = row.conflict
    if (!c) return row.content
    const types = c.types.map((n) =>
      n >= 0 && n <= 3 ? t(`community.feedback.conflictTypes.${n}`) : String(n)
    )
    return t('community.feedback.conflictLine', {
      types: types.join('、') || '-',
      mods: c.mods.join('、') || '-',
      detail: c.detail || '-'
    })
  }
}

/** 列与网页端一致（docs/internal/platform/features/feedback-messages.md §4.2）；回复与日志在详情侧栏中进行，操作列换成回复状态。 */
export function useFeedbackColumns(handlers: Handlers) {
  const { t } = useI18n()
  const text = useFeedbackText()

  return computed<DataTableColumns<PlayerFeedback>>(() => [
    {
      title: t('community.feedback.columns.item'),
      key: 'itemName',
      minWidth: 200,
      render: (r) => itemCell(r.itemName, r.itemId)
    },
    {
      title: t('community.feedback.columns.createdAt'),
      key: 'createdAt',
      width: 170,
      sorter: true,
      sortOrder: sortState(handlers.order.value),
      render: (r) => formatDateTimeSec(r.createdAt)
    },
    { title: t('community.feedback.columns.type'), key: 'type', width: 130 },
    {
      title: t('community.feedback.columns.content'),
      key: 'content',
      minWidth: 220,
      ellipsis: { tooltip: { contentStyle: { maxWidth: '420px' } } },
      render: text
    },
    {
      title: t('community.feedback.columns.images'),
      key: 'images',
      width: 110,
      render: (r) =>
        r.images.length
          ? h(ImageStrip, {
              images: r.images,
              limit: 1,
              onOpen: (i: number) => handlers.image(r.images, i)
            })
          : '-'
    },
    {
      title: t('community.feedback.columns.nickname'),
      key: 'nickname',
      width: 120,
      ellipsis: { tooltip: true }
    },
    {
      title: t('community.feedback.columns.status'),
      key: 'reply',
      width: 96,
      render: (r) => replyStatusCell(Boolean(r.reply), t)
    }
  ])
}
