import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { isOk, type Failure } from '@workbench/shared'
import type { EditorContextView } from '../../../../../../shared/dto/editor'
import { useRequest } from '../../../../composables/use-request'
import { editorApi } from '../editor-api'
import { formFromItem, type EditorEnv, type EditorForm } from '../model/form'
import { toFormInput } from '../model/input'
import { packageCategory } from '../model/package'
import { validate } from '../model/validate'
import { visibility } from '../model/visibility'
import { useConfirm } from '../../../../composables/use-confirm'
import { fillTemplate } from '../../../../domains/listing/listing-format'
import { useItemBriefsStore } from '../../../../stores/item-briefs.store'

export type DirectStep =
  'waiting' | 'packing' | 'updating' | 'saving' | 'testing' | 'done' | 'failed'

export interface DirectRow {
  readonly id: string
  readonly name: string
  readonly step: DirectStep
  readonly message: string
  /** 失败后可以改在编辑页处理：信息不完整、折扣活动审核中、保存被平台拒绝。 */
  readonly editable: boolean
}

/** 某一步失败：原因与能否改在编辑页处理。 */
class Stop extends Error {
  constructor(
    message: string,
    readonly editable: boolean
  ) {
    super(message)
  }
}

/** 各步骤共用的依赖。 */
interface Deps {
  readonly projectId: string
  readonly t: (key: string, values?: Record<string, unknown>) => string
  readonly reason: (failure: Failure) => string
  readonly context: () => Promise<EditorContextView>
  /** 机审排队确认：整批只问一次。 */
  readonly queueConfirmed: (length: number) => Promise<boolean>
}

interface Pushing {
  readonly id: string
  readonly env: EditorEnv
  readonly form: EditorForm
}

async function prepare(d: Deps, id: string): Promise<Pushing> {
  const ctx = await d.context()
  const item = await editorApi.item(id)
  if (!isOk(item)) throw new Stop(d.reason(item), false)
  const variant = ctx.user.canSyncPc ? 'new' : 'legacy'
  const env: EditorEnv = { ctx, item: item.value, variant, now: Date.now() }
  return { id, env, form: formFromItem(item.value, env) }
}

/** 与编辑页保存前的校验相同；还没换资源包时先不看资源分区。 */
function check(d: Deps, { env, form }: Pushing, packed: boolean): void {
  if (env.item?.discountActivityStatus === 'reviewing') {
    throw new Stop(d.t('editor.direct.discount'), true)
  }
  const issue = validate(form, env, visibility(form, env)).find(
    (i) => packed || i.section !== 'resource'
  )
  if (!issue) return
  const section = d.t(`editor.sections.${issue.section}`)
  const detail = d.t(issue.key, issue.params)
  throw new Stop(d.t('editor.direct.incomplete', { section, detail }), true)
}

async function pack(d: Deps, { id, env, form }: Pushing): Promise<void> {
  const upload = await editorApi.uploadProjectPackage({
    projectId: d.projectId,
    componentId: id,
    ...packageCategory(form, env)
  })
  if (!isOk(upload)) throw new Stop(d.reason(upload), false)
  const { uploadId, fileName } = upload.value
  form.pack = { ref: { kind: 'upload', uploadId }, name: fileName, addVersion: true }
}

async function save(d: Deps, { id, env, form }: Pushing): Promise<void> {
  const input = toFormInput(form, env, visibility(form, env))
  const send = () => editorApi.save({ itemId: id, form: input, checkApply: true })
  let outcome = await send()
  if (isOk(outcome) && outcome.value.needCheckApply) {
    if (!(await d.queueConfirmed(outcome.value.queueLength))) {
      throw new Stop(d.t('editor.direct.queueDeclined'), true)
    }
    outcome = await send()
  }
  if (!isOk(outcome)) throw new Stop(d.reason(outcome), true)
  if (outcome.value.needCheckApply) throw new Stop(d.t('editor.direct.queueDeclined'), true)
}

async function selfTest(d: Deps, id: string): Promise<void> {
  let result = await editorApi.selfTest(id, false)
  if (isOk(result) && result.value.needConfirm) {
    if (!(await d.queueConfirmed(result.value.queueLength))) {
      throw new Stop(d.t('editor.direct.testDeclined'), false)
    }
    result = await editorApi.selfTest(id, true)
  }
  if (!isOk(result)) {
    throw new Stop(d.t('editor.direct.testFailed', { reason: d.reason(result) }), false)
  }
  if (result.value.needConfirm) throw new Stop(d.t('editor.direct.testDeclined'), false)
}

/** 依赖：编辑页上下文只读一次；机审排队只问一次，之后的组件沿用这次的选择。 */
function useDeps(projectId: string): Deps {
  const { t } = useI18n()
  const confirm = useConfirm()
  const { failureText } = useRequest()
  let ctx: EditorContextView | null = null
  let queueAccepted: boolean | null = null
  return {
    projectId,
    t,
    reason: (failure) => failureText(failure) ?? t('errors.unknown'),
    async context() {
      if (ctx) return ctx
      const loaded = await editorApi.context()
      if (!isOk(loaded)) throw new Stop(failureText(loaded) ?? t('errors.unknown'), false)
      return (ctx = loaded.value)
    },
    async queueConfirmed(length) {
      const text = fillTemplate(ctx?.texts.queueTooLong ?? '', { queue_length: length })
      queueAccepted ??= await confirm({ content: text })
      return queueAccepted
    }
  }
}

/**
 * 直接推送：不打开编辑页，用组件现有的信息加上项目新打包的资源包，按编辑页相同的规则校验后保存；
 * 推送并自测时保存后提交机审自测。一个组件失败不影响其余组件。
 */
export function useDirectPush(projectId: string, withSelfTest: boolean) {
  const d = useDeps(projectId)
  const briefsStore = useItemBriefsStore()
  const rows = ref<DirectRow[]>([])
  const running = ref(false)
  let cancelled = false

  const update = (id: string, patch: Partial<DirectRow>): void =>
    void (rows.value = rows.value.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  // 取消后（离开页面、切换账号）进行中的组件也不再走下一步
  const proceed = (): void => {
    if (cancelled) throw new Stop(d.t('editor.direct.stopped'), false)
  }

  async function pushOne(id: string): Promise<void> {
    update(id, { step: 'packing' })
    const pushing = await prepare(d, id)
    proceed()
    update(id, { name: pushing.form.name })
    check(d, pushing, false)
    await pack(d, pushing)
    proceed()
    check(d, pushing, true)
    // 已上架组件走更新接口写入待审版本，界面明确区分“调用更新”与普通“保存”
    update(id, { step: pushing.env.item?.status === 'online' ? 'updating' : 'saving' })
    await save(d, pushing)
    briefsStore.invalidate([id])
    if (withSelfTest) {
      proceed()
      update(id, { step: 'testing' })
      await selfTest(d, id)
      briefsStore.invalidate([id])
    }
    update(id, { step: 'done' })
  }

  async function start(ids: readonly string[]): Promise<void> {
    rows.value = ids.map((id) => ({ id, name: '', step: 'waiting', message: '', editable: false }))
    running.value = true
    try {
      for (const id of ids) {
        if (cancelled) break
        try {
          await pushOne(id)
        } catch (error) {
          const stop = error instanceof Stop ? error : new Stop(d.t('errors.unknown'), false)
          update(id, { step: 'failed', message: stop.message, editable: stop.editable })
        }
      }
    } finally {
      running.value = false
    }
  }

  return { rows, running, start, cancel: () => void (cancelled = true) }
}
