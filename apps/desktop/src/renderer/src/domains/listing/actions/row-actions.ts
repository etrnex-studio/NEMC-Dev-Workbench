/** 行内与“更多”中的操作：顺序、显示与禁用条件见 docs/internal/platform/features/components.md §3.3。 */
import type { ListingAccount, ListingRowView, OpPlatform } from '../../../../../shared/dto/listing'

export type SaleKey = 'online' | 'weakOffline' | 'weakOfflinePe' | 'weakOfflinePc'

export type ActionKey =
  | 'view'
  | 'update'
  | 'adjustPrice'
  | 'exemptWeakOffline'
  | 'edit'
  | 'syncPcCreate'
  | 'syncPc'
  | 'feedback'
  | 'offlineReason'
  | 'scheduled'
  | SaleKey
  | 'selfTest'
  | 'cancelSelfTest'
  | 'applyReview'
  | 'cancelReview'
  | 'copy'
  | 'urgent'
  | 'perfExempt'
  | 'selfTestNoCheck'
  | 'perfService'
  | 'lobbyConfig'
  | 'storageSort'
  | 'viewData'
  | 'delete'

export interface RowAction {
  readonly key: ActionKey
  readonly inline: boolean
  readonly disabled: boolean
  /** 改变审核或售卖状态的动作，菜单中标注 L3。 */
  readonly l3: boolean
}

type Check = (row: ListingRowView, account: ListingAccount) => boolean

interface Rule {
  readonly key: ActionKey | ((row: ListingRowView, account: ListingAccount) => ActionKey)
  readonly when: Check
  readonly inline?: boolean
  readonly l3?: boolean
  readonly disabled?: Check
}

const is =
  (...statuses: ListingRowView['status'][]): Check =>
  (row) =>
    statuses.includes(row.status)

const dualSync = (row: ListingRowView, account: ListingAccount): boolean =>
  account.canSyncPc && row.syncPc

/** 第 11 项的名称：双端同步时按两端的弱下架设置组合。 */
export function saleKey(row: ListingRowView, account: ListingAccount): SaleKey {
  if (!dualSync(row, account)) return row.weakOffline ? 'weakOffline' : 'online'
  if (row.weakOffline && row.pcWeakOffline) return 'weakOffline'
  if (row.weakOffline) return 'weakOfflinePe'
  return row.pcWeakOffline ? 'weakOfflinePc' : 'online'
}

/** 弱下架确认时提交的操作端；非双端组件不带。 */
export function salePlatform(row: ListingRowView, account: ListingAccount): OpPlatform | null {
  if (!dualSync(row, account)) return null
  const key = saleKey(row, account)
  if (key === 'weakOfflinePe') return 'pe'
  return key === 'weakOfflinePc' ? 'pc' : 'all'
}

const DATA_TYPES = [6, 2, 1, 3]

/** 本月性能免审次数已用完，且没有处于审核中或已通过的免审。 */
const perfExemptUsedUp: Check = (row, account) =>
  row.perfExemptState === 'none' && account.perfExemptMonthly - row.perfExemptUsed <= 0

const RULES: readonly Rule[] = [
  { key: 'view', when: () => true, inline: true },
  { key: 'update', when: is('online'), inline: true },
  {
    key: 'adjustPrice',
    when: (r) => r.status === 'online' && (r.priceType === 'point' || r.priceType === 'diamond'),
    l3: true
  },
  {
    key: 'exemptWeakOffline',
    when: (r, a) => r.status === 'online' && a.weakOfflineRemain > 0,
    l3: true
  },
  { key: 'edit', when: is('draft', 'rejected'), inline: true },
  {
    key: 'syncPcCreate',
    when: (r, a) => r.canCreatePcSync && r.status === 'accepted' && !a.canSyncPc
  },
  { key: 'syncPc', when: (r, a) => a.official && r.canUpdatePc && !a.canSyncPc },
  { key: 'feedback', when: is('accepted', 'rejected', 'scheduled') },
  { key: 'offlineReason', when: (r) => r.platformOffline },
  { key: 'scheduled', when: is('scheduled'), l3: true },
  { key: saleKey, when: is('accepted'), inline: true, l3: true },
  { key: 'selfTest', when: is('draft'), l3: true },
  { key: 'cancelSelfTest', when: is('selfTest', 'selfTestPreparing'), l3: true },
  { key: 'applyReview', when: is('draft'), inline: true, l3: true },
  { key: 'cancelReview', when: is('reviewing', 'preparing'), inline: true, l3: true },
  { key: 'copy', when: (_r, a) => a.official },
  {
    key: 'urgent',
    when: is('reviewing', 'preparing'),
    l3: true,
    disabled: (r) => r.status === 'preparing' || r.urgent
  },
  {
    key: 'perfExempt',
    when: (_r, a) => a.perfExemptMonthly > 0,
    l3: true,
    disabled: perfExemptUsedUp
  },
  { key: 'selfTestNoCheck', when: is('draft'), l3: true },
  { key: 'perfService', when: (r) => r.perfServiceAvailable },
  { key: 'lobbyConfig', when: (r) => r.type === 6 },
  { key: 'storageSort', when: (r) => r.type === 6 },
  {
    key: 'viewData',
    when: (r, a) => a.canViewData && r.status === 'online' && DATA_TYPES.includes(r.type),
    inline: true
  },
  { key: 'delete', when: is('draft'), l3: true }
]

export function rowActions(row: ListingRowView, account: ListingAccount): RowAction[] {
  return RULES.filter((rule) => rule.when(row, account)).map((rule) => ({
    key: typeof rule.key === 'function' ? rule.key(row, account) : rule.key,
    inline: rule.inline ?? false,
    disabled: rule.disabled?.(row, account) ?? false,
    l3: rule.l3 ?? false
  }))
}
