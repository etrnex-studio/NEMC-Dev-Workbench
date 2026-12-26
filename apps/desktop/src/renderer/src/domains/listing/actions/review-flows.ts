/** 审核类流程：提审、撤销审核、自测、取消自测、申请加急（components.md §4.3.1–4.3.4）。 */
import type { ConflictNotify, ListingRowView } from '../../../../../shared/dto/listing'
import { listingApi } from '../listing-api'
import { cancelText, withQueue, type FlowEnv } from './flow-env'
import { PREREQUISITE_TYPE } from '../listing-format'
import { askReason } from './use-listing-dialogs'

const REPEAT_WINDOW = 259_200_000

/** 上架 3 天内再次提审属于重复提审；只在账号开关为真时提醒（非前置模组）。 */
export async function startReview(env: FlowEnv, row: ListingRowView): Promise<void> {
  const account = env.context()?.account
  const recent = row.onlineAt !== null && Date.now() - row.onlineAt < REPEAT_WINDOW
  if (account?.repeatReviewCheck && recent && row.type !== PREREQUISITE_TYPE) {
    if (!(await env.confirm({ content: env.t('listing.flows.repeatReview') }))) return
  }
  env.dialogs.review = row
}

/** 弱下架设置已过审、关联的电脑版组件还没申请弱下架时提醒处理。 */
async function remindRelated(env: FlowEnv, row: ListingRowView): Promise<void> {
  if (!row.weakOffline || !row.relatedPendingOffline || env.context()?.account.canSyncPc) return
  const go = await env.confirm({
    content: env.t('listing.flows.relatedOffline', { id: row.relatedItemId }),
    positiveText: env.t('listing.flows.goHandle'),
    tone: 'info'
  })
  if (go) env.info(env.t('listing.flows.pcFlowWeb'))
}

export async function submitReview(
  env: FlowEnv,
  row: ListingRowView,
  input: { text: string; conflict: ConflictNotify | null }
): Promise<void> {
  env.dialogs.busy = true
  try {
    const done = await withQueue(env, (confirmQueue) =>
      listingApi.applyReview(row.id, { ...input, confirmQueue })
    )
    if (!done) return
    env.dialogs.review = null
    env.success(env.t('listing.flows.reviewDone'))
    env.refresh()
    env.refreshContext()
  } finally {
    env.dialogs.busy = false
  }
  await remindRelated(env, row)
}

export async function cancelReview(env: FlowEnv, row: ListingRowView): Promise<void> {
  if (!(await env.confirm({ content: cancelText(env, row, 'listing.flows.cancelReview') }))) return
  const done = await env.run(
    () => listingApi.cancelReview(row.id),
    env.t('listing.flows.cancelReviewDone')
  )
  if (done !== undefined) {
    env.refresh()
    env.refreshContext()
  }
}

/** skipCheck 为免机审自测：不经过机审队列，也就没有排队确认。 */
export async function selfTest(
  env: FlowEnv,
  row: ListingRowView,
  skipCheck: boolean
): Promise<void> {
  if (!(await env.confirm({ content: env.t('listing.flows.selfTest', { name: row.name }) }))) return
  const done = skipCheck
    ? (await env.run(() => listingApi.selfTest(row.id, true, false))) !== undefined
    : await withQueue(env, (confirmQueue) => listingApi.selfTest(row.id, false, confirmQueue))
  if (!done) return
  env.success(env.t('listing.flows.selfTestDone'))
  env.refresh()
}

export async function cancelSelfTest(env: FlowEnv, row: ListingRowView): Promise<void> {
  if (!(await env.confirm({ content: cancelText(env, row, 'listing.flows.cancelSelfTest') })))
    return
  const done = await env.run(
    () => listingApi.cancelSelfTest(row.id),
    env.t('listing.flows.cancelSelfTestDone')
  )
  if (done !== undefined) {
    env.refresh()
    env.refreshContext()
  }
}

export async function urgent(env: FlowEnv, row: ListingRowView): Promise<void> {
  const reason = await askReason(env.dialogs, {
    title: env.t('listing.confirm.title'),
    message: env.t('listing.flows.urgentRemain', {
      count: env.context()?.account.urgentRemain ?? 0
    }),
    placeholder: env.t('listing.flows.urgentPlaceholder'),
    required: env.t('listing.flows.reasonRequired')
  })
  if (!reason) return
  if (!(await env.confirm({ content: env.t('listing.flows.urgentConfirm', { name: row.name }) })))
    return
  const done = await env.run(
    () => listingApi.urgent(row.id, reason),
    env.t('listing.flows.urgentDone')
  )
  if (done === undefined) return
  env.refresh()
  env.refreshContext()
}
