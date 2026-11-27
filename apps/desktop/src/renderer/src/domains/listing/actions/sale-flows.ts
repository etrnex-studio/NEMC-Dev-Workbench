/** 售卖类流程：上架与定时上架、押金、弱下架、取消预约、免审弱下架、删除、复制（components.md §4.3.5–4.3.9）。 */
import { fail, isOk } from '@workbench/shared'
import type { ListingRowView, OnlineInput } from '../../../../../shared/dto/listing'
import { listingApi } from '../listing-api'
import type { FlowEnv } from './flow-env'
import { formatDateTimeMin, formatDateTimeSec } from '../../../lib/date-format'
import { saleKey, salePlatform } from './row-actions'
import { askReason, type DepositState } from './use-listing-dialogs'

async function goOnline(env: FlowEnv, row: ListingRowView, input: OnlineInput): Promise<void> {
  env.dialogs.busy = true
  try {
    const outcome = await env.run(() => listingApi.online(row.id, input))
    if (!outcome) return
    env.dialogs.schedule = null
    if (outcome.depositRequired !== null) {
      env.dialogs.deposit = { row, amount: outcome.depositRequired, input }
      return
    }
    env.success(
      env.t(input.at === null ? 'listing.flows.onlineDone' : 'listing.flows.scheduleDone')
    )
    env.refresh()
  } finally {
    env.dialogs.busy = false
  }
}

/** 上架弹窗确认后再二次确认；双端同步组件以两端同时上架。 */
export async function submitOnline(
  env: FlowEnv,
  row: ListingRowView,
  at: number | null
): Promise<void> {
  const content =
    at === null
      ? env.t('listing.flows.onlineConfirm', { name: row.name })
      : env.t('listing.flows.scheduleConfirm', { name: row.name, time: formatDateTimeMin(at) })
  if (!(await env.confirm({ content }))) return
  await goOnline(env, row, { at, platform: row.syncPc ? 'all' : null })
}

/** 工作台只创建押金订单；演示账号视为已支付并重新上架，真实账号到网页端支付。 */
export async function payDeposit(env: FlowEnv, state: DepositState): Promise<void> {
  const bill = await env.run(() => listingApi.createDeposit(state.amount))
  if (!bill) return
  env.dialogs.deposit = null
  const demo = env.context()?.demo === true
  env.info(
    env.t(demo ? 'listing.dialogs.deposit.demoPaid' : 'listing.dialogs.deposit.real', {
      billId: bill.billId
    })
  )
  if (demo) await goOnline(env, state.row, state.input)
}

export async function confirmWeakOffline(env: FlowEnv, row: ListingRowView): Promise<void> {
  const account = env.context()?.account
  if (!account) return
  const key = saleKey(row, account)
  const action = env.t(`listing.actions.${key}`)
  if (
    !(await env.confirm({
      content: env.t('listing.flows.weakOfflineConfirm', { name: row.name, action })
    }))
  )
    return
  const platform = salePlatform(row, account)
  const done = await env.run(
    () => listingApi.online(row.id, { at: null, platform }),
    env.t(
      platform === 'all' ? 'listing.flows.weakOfflineBothDone' : 'listing.flows.weakOfflineDone'
    )
  )
  if (done) env.refresh()
}

export async function cancelSchedule(env: FlowEnv, row: ListingRowView): Promise<void> {
  const go = await env.confirm({
    title: env.t('listing.flows.cancelScheduleTitle'),
    content: env.t('listing.flows.cancelScheduleBody', { time: formatDateTimeSec(row.scheduledAt) })
  })
  if (!go) return
  const done = await env.run(
    () => listingApi.cancelSchedule(row.id),
    env.t('listing.flows.cancelScheduleDone')
  )
  if (done !== undefined) env.refresh()
}

export async function exemptWeakOffline(env: FlowEnv, row: ListingRowView): Promise<void> {
  const remain = env.context()?.account.weakOfflineRemain ?? 0
  const reason = await askReason(env.dialogs, {
    title: env.t('listing.confirm.title'),
    message: env.t('listing.flows.exemptPrompt', { n: remain }),
    placeholder: '',
    required: env.t('listing.flows.reasonRequired')
  })
  if (!reason) return
  if (!(await env.confirm({ content: env.t('listing.flows.exemptConfirm') }))) return
  const done = await env.run(
    () => listingApi.exemptWeakOffline(row.id, reason, row.syncPc),
    env.t('listing.flows.exemptDone')
  )
  if (done === undefined) return
  env.refresh()
  env.refreshContext()
}

export async function removeItem(env: FlowEnv, row: ListingRowView): Promise<void> {
  if (!(await env.confirm({ content: env.t('listing.flows.deleteBody', { name: row.name }) })))
    return
  const done = await env.run(
    () => listingApi.remove(row.id),
    env.t('listing.flows.deleteDone', { name: row.name })
  )
  if (done !== undefined) env.refresh()
}

/** 定价类型已下线的组件不能复制，平台以业务拒绝返回。 */
export async function copyItem(env: FlowEnv, row: ListingRowView): Promise<void> {
  const done = await env.run(async () => {
    const result = await listingApi.copy(row.id)
    return !isOk(result) && result.code === 'price_type_unavailable'
      ? fail('rejected', env.t('listing.flows.copyPriceType'))
      : result
  }, env.t('listing.flows.copyDone'))
  if (done !== undefined) env.refresh()
}
