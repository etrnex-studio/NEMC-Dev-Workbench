import type { Ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { ListingContextView, ListingRowView } from '../../../../../shared/dto/listing'
import { useRequest } from '../../../composables/use-request'
import { listingApi } from '../listing-api'
import type { FlowEnv } from './flow-env'
import * as review from './review-flows'
import type { ActionKey } from './row-actions'
import * as sale from './sale-flows'
import { useConfirm } from '../../../composables/use-confirm'
import { createDialogState } from './use-listing-dialogs'

const DAY = 86_400_000

type Handler = (env: FlowEnv, row: ListingRowView) => void | Promise<void>

/** 生成电脑版同步模组：未标记适配电脑版时先确认；电脑版流程在网页端完成。 */
async function syncPcCreate(env: FlowEnv, row: ListingRowView): Promise<void> {
  if (!row.suitsPc) {
    const go = await env.confirm({
      content: env.t('listing.flows.pcFlowWeb'),
      positiveText: env.t('listing.flows.syncPcSuitable'),
      tone: 'info'
    })
    if (!go) return
  }
  env.info(env.t('listing.flows.pcFlowWeb'))
}

function viewData(env: FlowEnv, row: ListingRowView): void {
  if (row.onlineAt !== null && Date.now() - row.onlineAt < DAY)
    return env.info(env.t('listing.flows.dataNotReady'))
  env.goData(row.id)
}

function perfExempt(env: FlowEnv, row: ListingRowView): void {
  if (row.perfExemptState === 'submitted')
    return env.info(env.t('listing.flows.perfExemptSubmitted'))
  if (row.perfExemptState === 'accepted') return env.info(env.t('listing.flows.perfExemptAccepted'))
  env.dialogs.perfExempt = row
}

function perfService(env: FlowEnv, row: ListingRowView): void {
  if (row.perfServiceStatus === 3) return env.info(env.t('listing.flows.perfServiceEvaluating'))
  env.dialogs.perfService = row
}

const HANDLERS: Readonly<Record<Exclude<ActionKey, 'view'>, Handler>> = {
  update: (env, row) => env.goEdit(row.id),
  edit: (env, row) => env.goEdit(row.id),
  adjustPrice: (env, row) => void (env.dialogs.price = row),
  exemptWeakOffline: sale.exemptWeakOffline,
  syncPcCreate,
  syncPc: (env) => env.info(env.t('listing.flows.pcFlowWeb')),
  feedback: (env, row) => void (env.dialogs.feedback = row),
  offlineReason: (env, row) =>
    void (env.dialogs.text = {
      title: env.t('listing.dialogs.offlineTitle'),
      body: row.platformOfflineReason
    }),
  scheduled: sale.cancelSchedule,
  online: (env, row) => void (env.dialogs.schedule = row),
  weakOffline: sale.confirmWeakOffline,
  weakOfflinePe: sale.confirmWeakOffline,
  weakOfflinePc: sale.confirmWeakOffline,
  selfTest: (env, row) => review.selfTest(env, row, false),
  selfTestNoCheck: (env, row) => review.selfTest(env, row, true),
  cancelSelfTest: review.cancelSelfTest,
  applyReview: review.startReview,
  cancelReview: review.cancelReview,
  copy: sale.copyItem,
  urgent: review.urgent,
  perfExempt,
  perfService,
  lobbyConfig: (env, row) => void (env.dialogs.lobby = row),
  storageSort: (env, row) => void (env.dialogs.storage = row),
  viewData,
  delete: sale.removeItem
}

interface ListingActionsOptions {
  readonly context: Ref<ListingContextView | null>
  readonly refresh: () => void
  readonly refreshContext: () => void
}

/** 列表页的动作入口：按操作键分派到对应的流程或弹窗。 */
export function useListingActions(options: ListingActionsOptions) {
  const { t } = useI18n()
  const router = useRouter()
  const message = useMessage()
  const { run } = useRequest()
  const dialogs = createDialogState()
  const env: FlowEnv = {
    t: (key, values) => (values ? t(key, values) : t(key)),
    confirm: useConfirm(),
    run,
    info: (text) => void message.info(text, { duration: 5000 }),
    success: (text) => void message.success(text),
    context: () => options.context.value,
    dialogs,
    refresh: options.refresh,
    refreshContext: options.refreshContext,
    openExternal: (url) => void listingApi.openExternal(url),
    goEdit: (id) => void router.push({ name: 'listingEdit', params: { id } }),
    goData: (id) => void router.push({ name: 'analyticsItem', params: { id } })
  }

  function handle(key: ActionKey, row: ListingRowView): void {
    if (key === 'view') return void router.push({ name: 'listingDetail', params: { id: row.id } })
    void HANDLERS[key](env, row)
  }

  return { env, dialogs, handle }
}

export type ListingActions = ReturnType<typeof useListingActions>
