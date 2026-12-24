import { ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { EditorFormInput, EditorSaveOutcome } from '../../../../../../shared/dto/editor'
import { useRequest } from '../../../../composables/use-request'
import { editorApi } from '../editor-api'
import { toFormInput } from '../model/input'
import type { Issue, SectionId } from '../model/validate'
import type { EditorState } from './use-editor-state'
import { useConfirm } from '../../../../composables/use-confirm'
import { fillTemplate } from '../../../../domains/listing/listing-format'
import { useItemBriefsStore } from '../../../../stores/item-briefs.store'

// 旧版：首次点击后 5 秒内的重复点击全部忽略
const LEGACY_GUARD_MS = 5000

/** 旧版各卡片的提示文案键。 */
const LEGACY_GROUP: Readonly<Record<SectionId, string>> = {
  basic: 'basic',
  price: 'price',
  online: 'online',
  resource: 'resource',
  images: 'resource',
  video: 'resource',
  detail: 'detail',
  summary: 'detail',
  guide: 'detail'
}

interface SaveOptions {
  readonly order: Ref<readonly SectionId[]>
  readonly scrollTo: (id: SectionId) => void
  /** 提交审核时保存成功，打开提审弹窗。 */
  readonly onSubmitted: (itemId: string) => void
  readonly onSaved: () => void
  /** 新建的组件第一次保存成功（保存或提交审核）时调用。 */
  readonly onCreated?: (itemId: string) => Promise<void>
}

/** 按页面上分区的顺序取第一条问题。 */
function firstIssue(issues: readonly Issue[], order: readonly SectionId[]): Issue | undefined {
  const rank = (i: Issue) => order.indexOf(i.section)
  return [...issues].sort((a, b) => rank(a) - rank(b))[0]
}

/** 旧版的防重：只记录第一次点击的时间，5 秒内的点击全部忽略。 */
function legacyGuard(state: EditorState): () => boolean {
  let firstClick = 0
  return () => {
    if (state.env.variant !== 'legacy') return false
    const now = Date.now()
    if (now - firstClick < LEGACY_GUARD_MS) return true
    firstClick = now
    return false
  }
}

/** 校验问题的提示：toast 类直接显示该条文案；其余提示分区未填完，旧版按卡片，新版按分区名。 */
function issueText(t: (key: string, v?: object) => string, state: EditorState, issue: Issue) {
  if (issue.toast) return t(issue.key, issue.params ?? {})
  const section = issue.section
  if (state.env.variant === 'legacy') return t(`editor.save.legacy.${LEGACY_GROUP[section]}`)
  return t('editor.save.incomplete', { section: t(`editor.sections.${section}`) })
}

export type UnchangedDecision = 'proceed' | 'skip_save_submit' | 'block_no_change'

/** 判断无改动时的处理：待提交审核 (init) 或当前页已保存组件点「提交审核」直接跳过保存并打开提审弹窗。 */
export function decideUnchangedAction(input: {
  readonly kind: 'save' | 'submit'
  readonly variant: 'new' | 'legacy'
  readonly existingItem: boolean
  readonly status: string | null
  readonly savedInSession: boolean
  readonly unchanged: boolean
}): UnchangedDecision {
  if (!input.unchanged || !input.existingItem) return 'proceed'
  if (input.kind === 'submit' && (input.status === 'init' || input.savedInSession)) {
    return 'skip_save_submit'
  }
  return input.variant === 'new' ? 'block_no_change' : 'proceed'
}

type PrecheckResult =
  | { readonly action: 'abort' }
  | { readonly action: 'skip_save_submit'; readonly itemId: string }
  | { readonly action: 'save'; readonly input: EditorFormInput; readonly serialized: string }

interface SaveRunnerDeps {
  readonly state: EditorState
  readonly options: SaveOptions
  readonly t: (key: string, v?: object) => string
  readonly message: ReturnType<typeof useMessage>
  readonly run: ReturnType<typeof useRequest>['run']
  readonly confirm: ReturnType<typeof useConfirm>
  readonly briefsStore: ReturnType<typeof useItemBriefsStore>
}

async function sendWithQueueConfirm(
  deps: Pick<SaveRunnerDeps, 'state' | 'run' | 'confirm'>,
  form: EditorFormInput,
  checkApply: boolean | null
): Promise<EditorSaveOutcome | undefined> {
  const outcome = await deps.run(() =>
    editorApi.save({ itemId: deps.state.itemId.value, form, checkApply })
  )
  if (!outcome?.needCheckApply) return outcome
  const content = fillTemplate(deps.state.env.ctx.texts.queueTooLong, {
    queue_length: outcome.queueLength
  })
  // 网页端确认后重发时 is_check_apply 仍为 true
  return (await deps.confirm({ content })) ? sendWithQueueConfirm(deps, form, true) : undefined
}

async function runPrecheck(
  deps: Pick<SaveRunnerDeps, 'state' | 'options' | 't' | 'message' | 'confirm'>,
  input: { readonly kind: 'save' | 'submit'; readonly snapshot: string; readonly saved: boolean }
): Promise<PrecheckResult> {
  const { state, options, t, message, confirm } = deps
  state.touched.value = true
  const issue = firstIssue(state.issues.value, options.order.value)
  if (issue) {
    options.scrollTo(issue.section)
    message.error(issueText(t, state, issue))
    return { action: 'abort' }
  }
  const form = toFormInput(state.form, state.env, state.vis.value)
  const serialized = JSON.stringify(form)
  const decision = decideUnchangedAction({
    kind: input.kind,
    variant: state.env.variant,
    existingItem: Boolean(state.itemId.value),
    status: state.env.item?.status ?? null,
    savedInSession: input.saved,
    unchanged: serialized === input.snapshot
  })
  if (decision === 'skip_save_submit' && state.itemId.value) {
    return { action: 'skip_save_submit', itemId: state.itemId.value }
  }
  if (decision === 'block_no_change') {
    message.error(t('editor.save.noChange'))
    return { action: 'abort' }
  }
  const reviewing = state.env.item?.discountActivityStatus === 'reviewing'
  if (reviewing && !(await confirm({ content: t('editor.save.discountActivity') }))) {
    return { action: 'abort' }
  }
  return { action: 'save', input: form, serialized }
}

async function finalizeOutcome(
  deps: Pick<SaveRunnerDeps, 'state' | 'options' | 't' | 'message' | 'briefsStore'>,
  info: {
    readonly kind: 'save' | 'submit'
    readonly created: boolean
    readonly outcome: EditorSaveOutcome
  }
): Promise<void> {
  const { state, options, t, message, briefsStore } = deps
  if (info.created && info.outcome.itemId) await options.onCreated?.(info.outcome.itemId)
  const savedId = (state.itemId.value = info.outcome.itemId || state.itemId.value)
  if (savedId) briefsStore.invalidate([savedId])
  if (info.kind === 'submit') return options.onSubmitted(info.outcome.itemId)
  message.success(t('editor.save.saved'))
  options.onSaved()
}

/** 保存与提交审核：校验、折扣活动确认、未改动处理、排队确认后重发。 */
export function useEditorSave(state: EditorState, options: SaveOptions) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const confirm = useConfirm()
  const briefsStore = useItemBriefsStore()
  const deps: SaveRunnerDeps = { state, options, t, message, run, confirm, briefsStore }
  const busy = ref<'save' | 'submit' | null>(null)
  let snapshot = JSON.stringify(toFormInput(state.form, state.env, state.vis.value))
  let savedInSession = false
  const guarded = legacyGuard(state)

  async function perform(kind: 'save' | 'submit'): Promise<void> {
    if (busy.value || guarded()) return
    busy.value = kind
    try {
      const checked = await runPrecheck(deps, { kind, snapshot, saved: savedInSession })
      if (checked.action === 'abort') return
      if (checked.action === 'skip_save_submit') return options.onSubmitted(checked.itemId)
      const created = state.itemId.value === null
      const outcome = await sendWithQueueConfirm(deps, checked.input, kind === 'save' ? true : null)
      if (!outcome) return
      snapshot = checked.serialized
      savedInSession = true
      await finalizeOutcome(deps, { kind, created, outcome })
    } finally {
      busy.value = null
    }
  }

  return { busy, save: () => perform('save'), submit: () => perform('submit') }
}
