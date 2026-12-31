import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import { useRequest } from '../../../../composables/use-request'
import { editorApi } from '../editor-api'
import { PRI } from '../../../../../../shared/editor'
import type { EditorState } from './use-editor-state'
import { useConfirm } from '../../../../composables/use-confirm'
import { fillTemplate } from '../../../../domains/listing/listing-format'

const THREE_DAYS = 259_200_000

/** 提交审核弹窗：冲突检测（AddOn 且账号允许）、排队确认后重发、成功后返回列表。 */
export function useReview(state: EditorState, onDone: () => void) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const confirm = useConfirm()
  const target = ref<{ itemId: string; name: string } | null>(null)
  const busy = ref(false)
  const notify = ref(0)
  const scopes = ref<number[]>([0])

  const conflictVisible = () =>
    state.form.priType === PRI.addon && state.env.ctx.user.canSetConflictNotify

  /** 上架 3 天内重提属于重复提审；新版只对 is_official 检查，旧版对非官方按 unlimit_review_limit 检查。 */
  function needsRepeatConfirm(): boolean {
    const { user } = state.env.ctx
    const online = state.env.item?.onlineTime
    const recent = online !== null && online !== undefined && Date.now() - online < THREE_DAYS
    if (!recent || state.form.priType === PRI.prerequisite) return false
    if (state.env.variant === 'new') return user.isOfficial
    return !user.official && user.unlimitReviewLimit
  }

  async function open(itemId: string): Promise<void> {
    if (needsRepeatConfirm() && !(await confirm({ content: t('editor.review.repeat') }))) return
    notify.value = 0
    scopes.value = [0]
    target.value = { itemId, name: state.form.name }
  }

  /** 选“全部”与具体范围互斥。 */
  function updateScopes(next: number[]): void {
    const added = next.find((s) => !scopes.value.includes(s))
    scopes.value = added === 0 ? [0] : next.filter((s) => s !== 0)
  }

  async function submit(text: string, checkApply = false): Promise<void> {
    const current = target.value
    if (!current) return
    if (conflictVisible() && notify.value !== 0 && scopes.value.length === 0) {
      message.error(t('editor.review.needScope'))
      return
    }
    const conflict = conflictVisible() ? { notify: notify.value, scopes: [...scopes.value] } : null
    busy.value = true
    const outcome = await run(() =>
      editorApi.applyReview({ itemId: current.itemId, text, conflict, checkApply })
    )
    busy.value = false
    if (!outcome) return
    if (outcome.needCheckApply) {
      const queue = { queue_length: outcome.queueLength }
      const content = fillTemplate(state.env.ctx.texts.queueTooLong, queue)
      if (await confirm({ content })) await submit(text, true)
      return
    }
    target.value = null
    message.success(t('editor.review.done'))
    onDone()
  }

  return { target, busy, notify, scopes, conflictVisible, updateScopes, open, submit }
}
