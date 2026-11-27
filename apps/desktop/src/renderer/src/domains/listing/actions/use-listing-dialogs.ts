import { reactive } from 'vue'
import type { ListingRowView, OnlineInput } from '../../../../../shared/dto/listing'

export interface ReasonAsk {
  readonly title: string
  readonly message: string
  readonly placeholder: string
  readonly required: string
  readonly resolve: (reason: string | null) => void
}

export interface TextShow {
  readonly title: string
  readonly body: string
  readonly footnote?: string
}

export interface DepositState {
  readonly row: ListingRowView
  readonly amount: number
  readonly input: OnlineInput
}

/** 列表页各弹窗的打开状态；值为对应的行，null 为关闭。 */
export function createDialogState() {
  return reactive({
    review: null as ListingRowView | null,
    schedule: null as ListingRowView | null,
    feedback: null as ListingRowView | null,
    price: null as ListingRowView | null,
    deposit: null as DepositState | null,
    reason: null as ReasonAsk | null,
    text: null as TextShow | null,
    perfExempt: null as ListingRowView | null,
    perfService: null as ListingRowView | null,
    lobby: null as ListingRowView | null,
    storage: null as ListingRowView | null,
    playPlan: false,
    busy: false
  })
}

export type DialogState = ReturnType<typeof createDialogState>

/** 以弹窗收集一段必填的原因，取消时得到 null。 */
export function askReason(
  dialogs: DialogState,
  options: Omit<ReasonAsk, 'resolve'>
): Promise<string | null> {
  return new Promise((resolve) => {
    dialogs.reason = {
      ...options,
      resolve: (reason) => {
        dialogs.reason = null
        resolve(reason)
      }
    }
  })
}
