import { computed, h, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTag, type DataTableColumns } from 'naive-ui'
import { Star } from 'lucide-vue-next'
import type { CommunitySortOrder, PlayerComment } from '../../../../../shared/dto/community'
import { formatDateTimeSec } from '../../../lib/date-format'
import { itemCell, sortState } from './use-feedback-columns'

export const COMMENT_TAGS = [0, 10, 20, 30, 40, 50, 60] as const

/** 评论类型可能返回数字代码或中文名：数字代码换成本地化文本，其余原样显示。 */
export function useCommentTag() {
  const { t } = useI18n()
  return (tag: string): string =>
    COMMENT_TAGS.some((n) => String(n) === tag) ? t(`community.comment.tags.${tag}`) : tag || '-'
}

/** 星级：金色星形加数字；没有评分时为“-”。 */
const starsCell = (stars: number | null) =>
  stars === null
    ? h('span', { class: 'muted' }, '-')
    : h('span', { class: 'stars-cell' }, [h(Star, { size: 12, fill: 'currentColor' }), stars])

/**
 * 评论列表：回复内容收进详情侧栏，原位置显示玩家的星级；操作列换成“已回复 / 未回复”标签，
 * 回复与日志在侧栏中进行（评论只能回复一次，docs/internal/platform/features/feedback-messages.md §4.5）。
 */
export function useCommentColumns(order: Ref<CommunitySortOrder | null>) {
  const { t } = useI18n()
  const tagText = useCommentTag()

  return computed<DataTableColumns<PlayerComment>>(() => [
    {
      title: t('community.comment.columns.item'),
      key: 'itemName',
      minWidth: 200,
      render: (r) => itemCell(r.itemName, r.itemId)
    },
    {
      title: t('community.comment.columns.publishedAt'),
      key: 'publishedAt',
      width: 170,
      sorter: true,
      sortOrder: sortState(order.value),
      render: (r) => formatDateTimeSec(r.publishedAt)
    },
    {
      title: t('community.comment.columns.tag'),
      key: 'tag',
      width: 110,
      render: (r) => tagText(r.tag)
    },
    {
      title: t('community.comment.columns.content'),
      key: 'content',
      minWidth: 220,
      ellipsis: { tooltip: { contentStyle: { maxWidth: '420px' } } }
    },
    {
      title: t('community.comment.columns.stars'),
      key: 'stars',
      width: 80,
      render: (r) => starsCell(r.stars)
    },
    {
      title: t('community.comment.columns.nickname'),
      key: 'nickname',
      width: 120,
      ellipsis: { tooltip: true }
    },
    {
      title: t('community.comment.columns.status'),
      key: 'replied',
      width: 96,
      render: (r) =>
        h(NTag, { size: 'small', bordered: false, type: r.replied ? 'success' : 'warning' }, () =>
          t(r.replied ? 'community.comment.replied' : 'community.comment.unreplied')
        )
    }
  ])
}
