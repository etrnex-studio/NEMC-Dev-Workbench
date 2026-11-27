import type { GoodsAction, GoodsRow, ResourceStatus } from '../../../../../../shared/dto/resources'

/** 库存表操作列的一项：提示文字、进入编辑或详情、状态动作、查看反馈。 */
export type StockOp =
  | { readonly kind: 'text'; readonly key: string; readonly danger?: boolean }
  | { readonly kind: 'edit'; readonly key: string }
  | { readonly kind: 'act'; readonly action: GoodsAction; readonly key: string }
  | { readonly kind: 'detail' }
  | { readonly kind: 'feedback' }

const EDIT: StockOp = { kind: 'edit', key: 'resources.common.edit' }
const DETAIL: StockOp = { kind: 'detail' }
const CANCEL_SELF_TEST: StockOp = {
  kind: 'act',
  action: 'cancel_self_test',
  key: 'resources.lobby.stock.cancelSelfTest'
}

// 网页端库存表的按钮条件（docs/internal/platform/features/pe-resources.md 二 §4）
const OPS: Partial<Record<ResourceStatus, readonly StockOp[]>> = {
  preparing: [{ kind: 'text', key: 'resources.lobby.stock.uploading' }],
  reject: [
    { kind: 'text', key: 'resources.lobby.stock.rejected', danger: true },
    { kind: 'edit', key: 'resources.lobby.stock.reedit' },
    { kind: 'feedback' }
  ],
  init: [
    EDIT,
    { kind: 'act', action: 'reviewing', key: 'resources.common.submitReview' },
    { kind: 'act', action: 'self_test', key: 'resources.lobby.stock.selfTest' }
  ],
  accept: [EDIT, { kind: 'act', action: 'online', key: 'resources.lobby.stock.toWindow' }],
  self_test: [CANCEL_SELF_TEST],
  self_test_prepare: [CANCEL_SELF_TEST],
  reviewing: [
    { kind: 'text', key: 'resources.lobby.stock.reviewing' },
    { kind: 'act', action: 'cancel_review', key: 'resources.common.cancelReview' }
  ],
  online: [
    { kind: 'act', action: 'offline', key: 'resources.lobby.stock.offline' },
    { kind: 'edit', key: 'resources.common.update' },
    DETAIL
  ],
  submitted: [DETAIL]
}

export function stockOps(row: GoodsRow): readonly StockOp[] {
  return (OPS[row.status] ?? []).filter((op) => op.kind !== 'feedback' || row.rejectMessage)
}
