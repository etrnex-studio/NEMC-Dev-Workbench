import { computed, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import type { ComboRow, ResourcesContextView } from '../../../../../../shared/dto/resources'
import { useConfirm } from '../../../../composables/use-confirm'
import { useRequest } from '../../../../composables/use-request'
import { comboApi } from '../resources-api'
import type { RowButton } from '../row-actions/row-button'
import { useNotice } from '../row-actions/use-notice'
import { useOnlineFlow } from '../row-actions/use-online-flow'
import { useApplyReview } from './use-apply-review'

type Act = 'self_test' | 'cancel_self_test' | 'cancel_review'

const ACT_TEXT: Readonly<Record<Act, readonly [string, string]>> = {
  self_test: ['selfTest', 'selfTestDone'],
  cancel_self_test: ['cancelSelfTest', 'cancelSelfTestDone'],
  cancel_review: ['cancelReview', 'cancelReviewDone']
}

/** 申请加急与免审弱下架：先填写原因；免审弱下架另需确认，成功后本地剩余次数减一（与网页端一致）。 */
function useReasonFlow(context: Ref<ResourcesContextView | null>, reload: () => void) {
  const { t } = useI18n()
  const { run } = useRequest()
  const confirm = useConfirm()
  const reason = ref<{ kind: 'urgent' | 'exempt'; row: ComboRow } | null>(null)
  const reasonBusy = ref(false)
  const exemptRemain = ref(0)
  watch(context, (c) => (exemptRemain.value = c?.user.exemptWeakOfflineRemain ?? 0), {
    immediate: true
  })

  async function submitReason(text: string): Promise<void> {
    const current = reason.value
    if (!current) return
    const exempt = current.kind === 'exempt'
    if (exempt && !(await confirm({ content: t('resources.combo.confirm.exempt') }))) return
    reasonBusy.value = true
    try {
      const { row } = current
      const call =
        current.kind === 'urgent'
          ? () => comboApi.act({ id: row.id, action: 'urgent', reason: text })
          : () => comboApi.exempt(row.id, text)
      const done = t(`resources.combo.confirm.${current.kind}Done`)
      if ((await run(call, done)) === undefined) return
      if (current.kind === 'exempt') exemptRemain.value -= 1
      reason.value = null
      reload()
    } finally {
      reasonBusy.value = false
    }
  }

  const reasonTip = computed(() => {
    const current = reason.value
    if (!current) return ''
    return current.kind === 'urgent'
      ? t('resources.combo.confirm.urgentInput', { n: context.value?.user.remainUrgentCount ?? 0 })
      : t('resources.combo.confirm.exemptInput', { n: exemptRemain.value })
  })

  return { reason, reasonBusy, reasonTip, submitReason, exemptRemain }
}

/** 整合包列表的行操作：按钮条件与网页端一致（docs/internal/platform/features/pe-resources.md 一 §4）。 */
export function useComboActions(context: Ref<ResourcesContextView | null>, reload: () => void) {
  const { t } = useI18n()
  const router = useRouter()
  const { run } = useRequest()
  const confirm = useConfirm()
  const notice = useNotice()
  const review = useApplyReview(context, reload)
  const online = useOnlineFlow({
    act: (row, appointAt) =>
      appointAt === undefined
        ? comboApi.act({ id: row.id, action: 'online' })
        : comboApi.act({ id: row.id, action: 'appoint_online', appointAt }),
    reload
  })

  async function act(row: ComboRow, action: Act): Promise<void> {
    const [ask, done] = ACT_TEXT[action]
    const content = t(`resources.combo.confirm.${ask}`, { name: row.name })
    if (!(await confirm({ content }))) return
    const result = await run(
      () => comboApi.act({ id: row.id, action }),
      t(`resources.combo.confirm.${done}`)
    )
    if (result !== undefined) reload()
  }

  async function feedback(row: ComboRow): Promise<void> {
    const text = await run(() => comboApi.feedback(row.id))
    if (text !== undefined) notice(text, t('resources.common.feedbackTitle'))
  }

  const open = (name: string, id: string) => void router.push({ name, params: { id } })

  return { ...useReasonFlow(context, reload), review, online, act, feedback, open }
}

export type ComboActions = ReturnType<typeof useComboActions>

interface ButtonRule {
  readonly key: string
  readonly label: string
  readonly primary: boolean
  readonly when: (row: ComboRow, env: RuleEnv) => boolean
  readonly run: (row: ComboRow, a: ComboActions) => void
  readonly disabled?: (row: ComboRow) => boolean
}

interface RuleEnv {
  readonly selfTest: boolean
  readonly exemptRemain: number
}

const mine = (row: ComboRow, status: string) => row.isCreator && row.status === status

// 顺序即网页端按钮顺序；“上架 / 弱下架 / 已定时上架”另行处理
const RULES: readonly ButtonRule[] = [
  {
    key: 'view',
    label: 'resources.common.view',
    primary: true,
    when: (r) => r.isCreator,
    run: (r, a) => a.open('listingComboDetail', r.id)
  },
  {
    key: 'edit',
    label: 'resources.common.edit',
    primary: true,
    when: (r) => r.status === 'reject' || r.status === 'init',
    run: (r, a) => a.open('listingComboEdit', r.id)
  },
  {
    key: 'update',
    label: 'resources.common.update',
    primary: true,
    when: (r) => r.status === 'accept' || r.status === 'online',
    run: (r, a) => a.open('listingComboEdit', r.id)
  },
  {
    key: 'exempt',
    label: 'resources.combo.actions.exempt',
    primary: false,
    when: (r, e) => mine(r, 'online') && e.exemptRemain > 0,
    run: (r, a) => (a.reason.value = { kind: 'exempt', row: r })
  },
  {
    key: 'feedback',
    label: 'resources.common.feedback',
    primary: true,
    when: (r) => mine(r, 'reject'),
    run: (r, a) => void a.feedback(r)
  },
  {
    key: 'selfTest',
    label: 'resources.combo.actions.selfTest',
    primary: false,
    when: (r, e) => e.selfTest && mine(r, 'init'),
    run: (r, a) => void a.act(r, 'self_test')
  },
  {
    key: 'cancelSelfTest',
    label: 'resources.combo.actions.cancelSelfTest',
    primary: false,
    when: (r, e) => e.selfTest && mine(r, 'self_test'),
    run: (r, a) => void a.act(r, 'cancel_self_test')
  },
  {
    key: 'review',
    label: 'resources.common.submitReview',
    primary: true,
    when: (r) => mine(r, 'init'),
    run: (r, a) => void a.review.start(r)
  },
  {
    key: 'cancelReview',
    label: 'resources.common.cancelReview',
    primary: true,
    when: (r) => mine(r, 'reviewing'),
    run: (r, a) => void a.act(r, 'cancel_review')
  },
  {
    key: 'urgent',
    label: 'resources.combo.actions.urgent',
    primary: false,
    when: (r) => mine(r, 'reviewing'),
    run: (r, a) => (a.reason.value = { kind: 'urgent', row: r }),
    disabled: (r) => r.urgent
  }
]

/** 一行的全部按钮，顺序与网页端一致。 */
export function comboRowButtons(
  row: ComboRow,
  a: ComboActions,
  options: { t: (key: string) => string; selfTest: boolean }
): RowButton[] {
  const env = { selfTest: options.selfTest, exemptRemain: a.exemptRemain.value }
  const buttons: RowButton[] = RULES.filter((rule) => rule.when(row, env)).map((rule) => ({
    key: rule.key,
    label: options.t(rule.label),
    primary: rule.primary,
    disabled: rule.disabled?.(row) ?? false,
    run: () => rule.run(row, a)
  }))
  if (row.isCreator && (row.status === 'accept' || row.status === 'appoint_online')) {
    buttons.push({
      key: 'online',
      label: a.online.label(row),
      primary: true,
      tip: a.online.scheduleTip(row),
      run: () => void a.online.start(row)
    })
  }
  return buttons
}
