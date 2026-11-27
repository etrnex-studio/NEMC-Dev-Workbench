import { computed, reactive, ref, shallowRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDialog, useMessage } from 'naive-ui'
import type { IncomeOrders, IncomeTargetKind, RefundFilter } from '../../../../../shared/dto/income'
import { useRequest } from '../../../composables/use-request'
import { formatDate, startOfDay } from '../../../lib/date-format'
import { incomeApi } from '../income-api'
import { spansYear } from './order-stats'

/** 每页 15 条，导出时按当前页偏移。 */
export const ORDERS_PAGE_SIZE = 15

export interface OrderTarget {
  readonly kind: IncomeTargetKind
  readonly itemId: string
  readonly itemName: string
}

/** 日期区间校验：未选择时提示，满一年时报错并清空；通过时返回本地 0 点的起止。 */
function useRangeCheck(range: Ref<[number, number] | null>) {
  const { t } = useI18n()
  const dialog = useDialog()
  const message = useMessage()
  return (): [number, number] | null => {
    if (!range.value) {
      dialog.info({
        title: t('income.common.notice'),
        content: t('income.stats.pickRange'),
        positiveText: t('income.common.confirm')
      })
      return null
    }
    const [from, to] = range.value.map(startOfDay) as [number, number]
    if (spansYear(from, to)) {
      message.error(t('income.stats.overYear'))
      range.value = null
      return null
    }
    return [from, to]
  }
}

/** 收益统计的查询状态：一次取回全部订单，前端分页。 */
export function useIncomeOrders(target: () => OrderTarget) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()

  const range = ref<[number, number] | null>(null)
  const validRange = useRangeCheck(range)
  const refund = ref<RefundFilter | 0 | null>(0)
  const lobby = reactive({ orderId: '', playerId: '', nickname: '', productName: '' })
  const result = shallowRef<IncomeOrders | null>(null)
  const phase = ref<'initial' | 'loading' | 'done'>('initial')
  const queried = ref<[number, number] | null>(null)
  const page = ref(1)

  const emptyText = computed(() => {
    if (phase.value === 'loading') return t('income.stats.emptyLoading')
    if (phase.value === 'initial' || !queried.value) return t('income.stats.emptyInitial')
    const [from, to] = queried.value
    return t('income.stats.emptyResult', { from: formatDate(from), to: formatDate(to) })
  })

  async function query(): Promise<void> {
    const span = validRange()
    if (!span) return
    const { kind, itemId } = target()
    phase.value = 'loading'
    const value = await run(() =>
      incomeApi.orders({
        kind,
        itemId,
        from: span[0],
        to: span[1],
        ...(refund.value ? { refundStatus: refund.value } : {}),
        ...(kind === 'lobby' ? lobby : {})
      })
    )
    if (value) {
      result.value = value
      queried.value = span
      page.value = 1
    }
    phase.value = value || result.value ? 'done' : 'initial'
  }

  async function exportOrders(): Promise<void> {
    const span = queried.value
    if (!span) return
    const { kind, itemId } = target()
    const start = (page.value - 1) * ORDERS_PAGE_SIZE
    const saved = await run(() =>
      incomeApi.exportOrders({ kind, itemId, from: span[0], to: span[1], start })
    )
    if (saved) message.success(t('income.stats.exported', { path: saved.path }))
  }

  return { range, refund, lobby, result, phase, queried, page, emptyText, query, exportOrders }
}
