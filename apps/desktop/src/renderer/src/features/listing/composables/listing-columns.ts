import { h, type VNodeChild } from 'vue'
import { NTag, type DataTableColumns } from 'naive-ui'
import type {
  ListingContextView,
  ListingRowView,
  ListingSort,
  ListingSortKey,
  ListingStatus
} from '../../../../../shared/dto/listing'
import type { ProjectLinkView } from '../../../../../shared/dto/projects'
import StatusDot, { type StatusDotTone } from '../../../components/base/StatusDot.vue'
import ItemThumb from '../../../components/domain/ItemThumb.vue'
import ProjectLinkBadge from '../components/ProjectLinkBadge.vue'
import { formatDateTimeSec } from '../../../lib/date-format'
import { typeLabel } from '../../../domains/listing/listing-format'
import RowActions from '../../../domains/listing/actions/RowActions.vue'
import type { ActionKey } from '../../../domains/listing/actions/row-actions'

/** 表格行：组件本身，或其试玩模组子行（只显示名称与 ID，没有操作）。 */
export interface TableRow {
  readonly key: string
  readonly item: ListingRowView | null
  readonly demo: { readonly id: string; readonly name: string } | null
  readonly children?: TableRow[]
}

export function toTableRows(rows: readonly ListingRowView[]): TableRow[] {
  return rows.map((item) => ({
    key: item.id,
    item,
    demo: null,
    ...(item.demo
      ? { children: [{ key: `${item.id}:${item.demo.id}`, item: null, demo: item.demo }] }
      : {})
  }))
}

type Tone = 'success' | 'error' | 'warning' | 'info' | 'default'

const STATUS_TONE: Readonly<Record<ListingStatus, Tone>> = {
  online: 'success',
  accepted: 'success',
  rejected: 'error',
  reviewing: 'info',
  preparing: 'default',
  draft: 'default',
  scheduled: 'warning',
  selfTest: 'info',
  selfTestPreparing: 'default',
  onlinePreparing: 'default',
  unknown: 'default'
}

interface ColumnOptions {
  readonly t: (key: string, values?: Record<string, unknown>) => string
  readonly context: ListingContextView
  readonly showRating: boolean
  readonly sort: ListingSort | null
  /** 组件图标地址；还没有取到时为空，显示首字缩略图。 */
  readonly iconOf: (id: string) => string
  /** 关联到该组件的本地项目；没有时不显示关联标记。 */
  readonly linksOf: (id: string) => readonly ProjectLinkView[]
  readonly onAction: (key: ActionKey, row: ListingRowView) => void
}

function nameTags(row: TableRow, o: ColumnOptions): VNodeChild[] {
  const item = row.item
  const tags: [string, Tone][] = []
  if (row.demo) tags.push(['listing.tags.demo', 'info'])
  if (item && item.priceRank === -100 && o.context.priceRankSwitch)
    tags.push(['listing.tags.unfinished', 'warning'])
  if (item?.earlyAccess) tags.push(['listing.tags.earlyAccess', 'info'])
  return tags.map(([key, type]) => h(NTag, { size: 'tiny', bordered: false, type }, () => o.t(key)))
}

function nameCell(row: TableRow, o: ColumnOptions): VNodeChild {
  const base = row.item ?? row.demo
  const links = row.item ? o.linksOf(row.item.id) : []
  const text = h('div', { class: 'name-cell__text' }, [
    h('div', { class: 'name-cell__title' }, [
      h('span', { class: 'name-cell__name' }, base?.name),
      links.length ? h(ProjectLinkBadge, { links }) : null,
      ...nameTags(row, o)
    ]),
    h('div', { class: 'name-cell__id' }, base?.id)
  ])
  if (!row.item) return h('div', { class: 'name-cell' }, [text])
  const thumb = h(ItemThumb, { url: o.iconOf(row.item.id), name: row.item.name, size: 36 })
  return h('div', { class: 'name-cell' }, [thumb, text])
}

const STATUS_DOT: Readonly<Record<ListingStatus, StatusDotTone>> = {
  online: 'success',
  accepted: 'success',
  rejected: 'error',
  reviewing: 'info',
  preparing: 'muted',
  draft: 'warning',
  scheduled: 'warning',
  selfTest: 'info',
  selfTestPreparing: 'muted',
  onlinePreparing: 'muted',
  unknown: 'muted'
}

function statusCell(item: ListingRowView, o: ColumnOptions): VNodeChild {
  const suffix = item.syncPc ? o.t('listing.status.syncSuffix') : ''
  const label = `${o.t(`listing.status.${item.status}`)}${suffix}`
  if (item.status === 'rejected' || item.status === 'scheduled') {
    return h(
      NTag,
      { size: 'small', bordered: false, round: true, type: STATUS_TONE[item.status] },
      {
        icon: () => h('span', { class: 'status-dot' }),
        default: () => label
      }
    )
  }
  return h('span', { class: 'status-plain' }, [
    h(StatusDot, { tone: STATUS_DOT[item.status] }),
    h('span', label)
  ])
}

function actionsCell(item: ListingRowView, o: ColumnOptions): VNodeChild {
  return h(RowActions, {
    row: item,
    account: o.context.account,
    onAction: (key: ActionKey) => o.onAction(key, item)
  })
}

const sortOrder = (key: ListingSortKey, sort: ListingSort | null): 'ascend' | 'descend' | false =>
  sort?.key === key ? (sort.order === 'asc' ? 'ascend' : 'descend') : false

const TITLES: Readonly<Record<ListingSortKey, string>> = {
  name: 'name',
  type: 'type',
  ratingLevel: 'rating',
  createdAt: 'createdAt',
  submittedAt: 'submittedAt',
  status: 'status'
}

export function listingColumns(o: ColumnOptions): DataTableColumns<TableRow> {
  const item = (render: (row: ListingRowView) => VNodeChild) => (row: TableRow) =>
    row.item ? render(row.item) : null
  const column = (
    key: ListingSortKey,
    minWidth: number,
    render: (row: TableRow) => VNodeChild
  ) => ({
    title: o.t(`listing.columns.${TITLES[key]}`),
    key,
    minWidth,
    sorter: true as const,
    sortOrder: sortOrder(key, o.sort),
    render
  })
  const time = (value: number | null) => h('span', { class: 'cell-time' }, formatDateTimeSec(value))
  return [
    column('name', 260, (row) => nameCell(row, o)),
    column(
      'status',
      130,
      item((r) => statusCell(r, o))
    ),
    column(
      'type',
      100,
      item((r) => typeLabel(r.type, o.context.typeNames, o.t))
    ),
    ...(o.showRating
      ? [
          column(
            'ratingLevel',
            120,
            item((r) => r.ratingLevel || '-')
          )
        ]
      : []),
    column(
      'createdAt',
      170,
      item((r) => time(r.createdAt))
    ),
    column(
      'submittedAt',
      170,
      item((r) => time(r.submittedAt))
    ),
    {
      title: o.t('listing.columns.actions'),
      key: 'actions',
      width: 240,
      align: 'right' as const,
      render: item((r) => actionsCell(r, o))
    }
  ]
}
