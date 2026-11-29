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

/** 保存与提交审核：校验、折扣活动确认、未改动拦截、排队确认后重发。 */
export function useEditorSave(state: EditorState, options: SaveOptions) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const confirm = useConfirm()
  const briefsStore = useItemBriefsStore()
  const busy = ref<'save' | 'submit' | null>(null)
  const json = (input: EditorFormInput) => JSON.stringify(input)
  const snapshot = json(toFormInput(state.form, state.env, state.vis.value))
  const guarded = legacyGuard(state)

  async function precheck(): Promise<EditorFormInput | null> {
    state.touched.value = true
    const issue = firstIssue(state.issues.value, options.order.value)
    if (issue) {
      options.scrollTo(issue.section)
      message.error(issueText(t, state, issue))
      return null
    }
    const reviewing = state.env.item?.discountActivityStatus === 'reviewing'
    if (reviewing && !(await confirm({ content: t('editor.save.discountActivity') }))) return null
    const input = toFormInput(state.form, state.env, state.vis.value)
    if (state.env.variant === 'new' && state.env.item && json(input) === snapshot) {
      message.error(t('editor.save.noChange'))
      return null
    }
    return input
  }

  async function send(
    form: EditorFormInput,
    checkApply: boolean | null
  ): Promise<EditorSaveOutcome | undefined> {
    const outcome = await run(() =>
      editorApi.save({ itemId: state.itemId.value, form, checkApply })
    )
    if (!outcome?.needCheckApply) return outcome
    const content = fillTemplate(state.env.ctx.texts.queueTooLong, {
      queue_length: outcome.queueLength
    })
    // 网页端确认后重发时 is_check_apply 仍为 true
    return (await confirm({ content })) ? send(form, true) : undefined
  }

  async function perform(kind: 'save' | 'submit'): Promise<void> {
    if (busy.value || guarded()) return
    busy.value = kind
    try {
      const input = await precheck()
      const created = state.itemId.value === null
      const outcome = input ? await send(input, kind === 'save' ? true : null) : undefined
      if (!outcome) return
      if (created && outcome.itemId) await options.onCreated?.(outcome.itemId)
      const savedId = (state.itemId.value = outcome.itemId || state.itemId.value)
      if (savedId) briefsStore.invalidate([savedId])
      if (kind === 'submit') return options.onSubmitted(outcome.itemId)
      message.success(t('editor.save.saved'))
      options.onSaved()
    } finally {
      busy.value = null
    }
  }

  return { busy, save: () => perform('save'), submit: () => perform('submit') }
}
