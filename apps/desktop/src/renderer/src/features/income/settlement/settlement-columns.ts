/** 收益结算表的列：每格上下两半分别是手机端与电脑端（data-income.md §5.4）。 */
import { h, type VNodeChild } from 'vue'
import { NButton, NDropdown, NTag, NTooltip, type DataTableColumns } from 'naive-ui'
import { Info, MoreHorizontal } from 'lucide-vue-next'
import type {
  SettlementAccount,
  SettlementCell,
  SettlementMonth,
  SettlementStatus
} from '../../../../../shared/dto/income'
import { formatCount, formatMonth, formatYuan } from '../format'
import {
  availableTip,
  mainActionOf,
  monthIncomeTip,
  penaltyTip,
  refundTip,
  showsMainAction,
  showsWhitelistEntry,
  type TipLine
} from './settlement-rules'
import type { CellTarget } from './use-settlement-actions'

type Platform = 'pe' | 'pc'
type Column = DataTableColumns<SettlementMonth>[number]

export interface ColumnContext {
  readonly t: (key: string, params?: Record<string, unknown>) => string
  readonly account: SettlementAccount
  readonly usageCostVisible: boolean
  readonly monthOrder: 'ascend' | 'descend'
  readonly onMain: (target: CellTarget) => void
  readonly onAppeal: (target: CellTarget) => void
  readonly onDetail: (target: CellTarget) => void
  /** 激励金额点击后打开激励专区的激励历史。 */
  readonly onIncentive: () => void
}

const STATUS_TYPE: Readonly<
  Record<SettlementStatus, 'default' | 'success' | 'warning' | 'error' | 'info'>
> = {
  init: 'default',
  fail: 'error',
  applying: 'info',
  pay_success: 'success',
  pay_fail: 'error',
  need_modify: 'warning',
  other: 'default'
}

const PLATFORMS: readonly Platform[] = ['pe', 'pc']

/** 一格中的上下两半。 */
function split(
  row: SettlementMonth,
  render: (cell: SettlementCell | null, platform: Platform) => VNodeChild
): VNodeChild {
  return h(
    'div',
    { class: 'cells' },
    PLATFORMS.map((p) => h('div', { class: 'cells__item' }, [render(row[p], p)]))
  )
}

function withTip(ctx: ColumnContext, text: string, lines: readonly TipLine[]): VNodeChild {
  if (lines.length === 0) return text
  return h('span', { class: 'tip-cell' }, [
    text,
    h(
      NTooltip,
      { placement: 'right' },
      {
        trigger: () => h(Info, { size: 13, class: 'tip-cell__icon' }),
        default: () => lines.map((l) => h('div', ctx.t(l.key, l.params)))
      }
    )
  ])
}

const yuanOr = (ctx: ColumnContext, n: number | null, fallback: string): string =>
  n === null ? ctx.t(fallback) : ctx.t('income.common.yuan', { n: formatYuan(n) })

const sumOf = (row: SettlementMonth, pick: (c: SettlementCell) => number | null): number =>
  (row.pe ? (pick(row.pe) ?? 0) : 0) + (row.pc ? (pick(row.pc) ?? 0) : 0)

function amountColumns(ctx: ColumnContext): Column[] {
  const pending = 'income.common.pending'
  return [
    {
      title: ctx.t('income.settle.columns.income'),
      key: 'income',
      minWidth: 140,
      render: (row) =>
        split(row, (c) =>
          !c || c.income === null
            ? ctx.t(pending)
            : withTip(ctx, yuanOr(ctx, c.income, pending), monthIncomeTip(c))
        )
    },
    {
      title: ctx.t('income.settle.columns.available'),
      key: 'available',
      minWidth: 150,
      render: (row) => split(row, (c) => availableText(ctx, c))
    },
    {
      title: ctx.t('income.settle.columns.diamonds'),
      key: 'diamonds',
      minWidth: 120,
      render: (row) =>
        split(row, (c) =>
          !c || c.totalDiamond === null
            ? ctx.t(pending)
            : withTip(ctx, formatCount(c.totalDiamond), refundTip(c))
        )
    },
    {
      title: ctx.t('income.settle.columns.incentive'),
      key: 'incentive',
      minWidth: 110,
      render: (row) => split(row, (c) => incentiveLink(ctx, c))
    },
    {
      title: ctx.t('income.settle.columns.penalty'),
      key: 'penalty',
      minWidth: 110,
      render: (row) =>
        split(row, (c) =>
          c?.penaltyPaid
            ? withTip(ctx, yuanOr(ctx, c.penaltyPaid, pending), penaltyTip(c))
            : ctx.t('income.common.none')
        )
    }
  ]
}

function incentiveLink(ctx: ColumnContext, c: SettlementCell | null): VNodeChild {
  const text = yuanOr(ctx, c?.incentiveIncome ?? null, 'income.common.pending')
  return h(
    NTooltip,
    { placement: 'top' },
    {
      trigger: () =>
        h(NButton, { text: true, type: 'primary', onClick: ctx.onIncentive }, () => text),
      default: () => ctx.t('incentive.history.fromSettlement')
    }
  )
}

function availableText(ctx: ColumnContext, c: SettlementCell | null): VNodeChild {
  if (!c) return ctx.t('income.common.pending')
  if (showsWhitelistEntry(c, ctx.account)) return ctx.t('income.settle.whitelistOpen')
  if (c.availableIncome === null) return ctx.t('income.common.pending')
  return withTip(ctx, yuanOr(ctx, c.availableIncome, ''), availableTip(c))
}

/** 畅玩计划收益与网络服预估用量成本：两个平台相加，不分格。 */
function totalColumns(ctx: ColumnContext): Column[] {
  const total = (pick: (c: SettlementCell) => number | null) => (row: SettlementMonth) =>
    ctx.t('income.common.yuan', { n: formatYuan(sumOf(row, pick)) })
  const columns: Column[] = [
    {
      title: ctx.t('income.settle.columns.playPlan'),
      key: 'playPlan',
      minWidth: 120,
      render: total((c) => c.playPlanIncome)
    }
  ]
  if (!ctx.usageCostVisible) return columns
  return [
    ...columns,
    {
      title: ctx.t('income.settle.columns.usage'),
      key: 'usage',
      minWidth: 150,
      render: total((c) => c.usageCost)
    }
  ]
}

function statusView(ctx: ColumnContext, c: SettlementCell | null): VNodeChild {
  if (!c) return ctx.t('income.settle.status.other')
  const tag = h(NTag, { size: 'small', bordered: false, type: STATUS_TYPE[c.status] }, () =>
    ctx.t(`income.settle.status.${c.status}`)
  )
  if (c.status !== 'fail' || !c.failReason) return tag
  return h('div', { class: 'status-cell' }, [
    tag,
    h(NTooltip, null, {
      trigger: () => h('span', { class: 'status-cell__reason' }, c.failReason),
      default: () => c.failReason
    })
  ])
}

function actionView(ctx: ColumnContext, target: CellTarget): VNodeChild {
  const { cell } = target
  if (!cell.id && !showsMainAction(cell, ctx.account))
    return h('span', { class: 'cells__placeholder' })
  const small = (label: string, onClick: () => void) =>
    h(NButton, { size: 'tiny', onClick }, () => ctx.t(label))
  if (!showsMainAction(cell, ctx.account)) {
    return h('div', { class: 'ops' }, [
      small('income.settle.actions.appeal', () => ctx.onAppeal(target)),
      small('income.settle.actions.detail', () => ctx.onDetail(target))
    ])
  }
  const options = [
    { key: 'appeal', label: ctx.t('income.settle.actions.appeal') },
    { key: 'detail', label: ctx.t('income.settle.actions.detail') }
  ]
  return h('div', { class: 'ops' }, [
    h(NButton, { size: 'tiny', type: 'primary', onClick: () => ctx.onMain(target) }, () =>
      ctx.t(`income.settle.actions.${mainActionOf(cell) ?? 'start'}`)
    ),
    h(
      NDropdown,
      {
        options,
        trigger: 'click',
        placement: 'bottom-end',
        onSelect: (key: string) => (key === 'appeal' ? ctx.onAppeal(target) : ctx.onDetail(target))
      },
      () =>
        h(NButton, { size: 'tiny', quaternary: true, title: ctx.t('income.common.more') }, () =>
          h(MoreHorizontal, { size: 14 })
        )
    )
  ])
}

function headColumns(ctx: ColumnContext): Column[] {
  return [
    {
      title: ctx.t('income.settle.columns.month'),
      key: 'month',
      width: 96,
      sorter: true,
      sortOrder: ctx.monthOrder,
      render: (row) => formatMonth(row.month)
    },
    {
      title: ctx.t('income.settle.columns.platform'),
      key: 'platform',
      width: 80,
      render: (row) => split(row, (_c, p) => ctx.t(`income.settle.platforms.${p}`))
    },
    {
      title: ctx.t('income.settle.columns.appliedAt'),
      key: 'appliedAt',
      minWidth: 150,
      render: (row) => split(row, (c) => c?.appliedAt || ctx.t('income.settle.noApply'))
    }
  ]
}

function tailColumns(ctx: ColumnContext): Column[] {
  return [
    {
      title: ctx.t('income.settle.columns.tax'),
      key: 'tax',
      minWidth: 100,
      render: (row) =>
        split(row, (c) =>
          ctx.account.oversea
            ? ctx.t('income.common.pending')
            : yuanOr(ctx, c?.tax ?? null, 'income.common.pending')
        )
    },
    {
      title: ctx.t('income.settle.columns.status'),
      key: 'status',
      minWidth: 130,
      render: (row) => split(row, (c) => statusView(ctx, c))
    },
    {
      title: ctx.t('income.settle.columns.actions'),
      key: 'actions',
      width: 210,
      fixed: 'right',
      render: (row) =>
        split(row, (c, platform) =>
          c
            ? actionView(ctx, { cell: c, month: row.month, platform })
            : h('span', { class: 'cells__placeholder' })
        )
    }
  ]
}

export function settlementColumns(ctx: ColumnContext): DataTableColumns<SettlementMonth> {
  return [...headColumns(ctx), ...amountColumns(ctx), ...totalColumns(ctx), ...tailColumns(ctx)]
}
