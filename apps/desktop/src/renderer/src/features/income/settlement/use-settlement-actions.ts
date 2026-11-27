import { ref, shallowRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDialog, useMessage } from 'naive-ui'
import type {
  SettlementAccount,
  SettlementCell,
  SettlementDetail
} from '../../../../../shared/dto/income'
import { useRequest } from '../../../composables/use-request'
import { incomeApi } from '../income-api'
import { mainActionOf } from './settlement-rules'

/** 表格中的一格：某月某平台。 */
export interface CellTarget {
  readonly cell: SettlementCell
  readonly month: string
  readonly platform: 'pe' | 'pc'
}

export interface DetailTarget extends CellTarget {
  readonly detail: SettlementDetail
}

/** 打开结算信息或收益详情前先取详情；取详情期间显示加载遮罩。 */
function useDetailLoader() {
  const { run } = useRequest()
  const busy = ref(false)
  async function withDetail(target: CellTarget): Promise<DetailTarget | null> {
    busy.value = true
    try {
      const value = await run(() => incomeApi.settlementDetail(target.cell.id))
      return value ? { ...target, detail: value } : null
    } finally {
      busy.value = false
    }
  }
  return { busy, withDetail }
}

/** 收益结算的按钮流程：先同意协议，再按状态打开结算信息、快递单号或提示状态已变化。 */
export function useSettlementActions(account: Ref<SettlementAccount | null>) {
  const { t } = useI18n()
  const dialog = useDialog()
  const message = useMessage()
  const { busy, withDetail } = useDetailLoader()

  const agreementOpen = ref(false)
  // 同意后只在本页记住，与网页端一致：本地把 bonus_agreement 置为已同意
  const agreed = ref(false)
  const info = shallowRef<DetailTarget | null>(null)
  const detail = shallowRef<DetailTarget | null>(null)
  const appealId = ref<string | null>(null)
  const expressId = ref<string | null>(null)

  async function openInfo(target: CellTarget): Promise<void> {
    info.value = await withDetail(target)
  }

  function confirmReapply(target: CellTarget): void {
    dialog.warning({
      title: t('income.settle.reapplyTitle'),
      content: t('income.settle.reapplyContent'),
      positiveText: t('income.settle.reapplyOk'),
      negativeText: t('common.cancel'),
      onPositiveClick: () => void openInfo(target)
    })
  }

  function main(target: CellTarget): void {
    if (account.value?.agreementRequired && !agreed.value) {
      agreementOpen.value = true
      return
    }
    const action = mainActionOf(target.cell)
    if (action === 'reapply') return confirmReapply(target)
    if (action === 'start' || action === 'retry') return void openInfo(target)
    if (action === 'express') {
      expressId.value = target.cell.id
      return
    }
    message.warning(t('income.settle.stateChanged'))
  }

  async function openDetail(target: CellTarget): Promise<void> {
    const review = account.value?.infoReview
    if (review === 'reviewing') return void message.error(t('income.settle.infoReviewing'))
    if (review === 'needUpdate') return void message.error(t('income.settle.infoNeedUpdate'))
    detail.value = await withDetail(target)
  }

  function onAgreement(agree: boolean): void {
    agreementOpen.value = false
    if (agree) agreed.value = true
  }

  return {
    agreementOpen,
    info,
    detail,
    appealId,
    expressId,
    busy,
    main,
    openDetail,
    appeal: (target: CellTarget) => (appealId.value = target.cell.id),
    onAgreement
  }
}
