import { ref } from 'vue'
import { useRouter, type Router } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import { useRequest } from '../../../../composables/use-request'
import { editorApi } from '../editor-api'
import { packageCategory } from '../../../../../../shared/editor'
import type { ProjectLink } from '../model/project-link'
import type { EditorState } from './use-editor-state'
import { useConfirm } from '../../../../composables/use-confirm'
import { fillTemplate } from '../../../../domains/listing/listing-format'
import { useItemBriefsStore } from '../../../../stores/item-briefs.store'

/** 机审自测：先确认动作，平台要求确认排队时再确认一次后重发。 */
function useSelfTest(state: EditorState) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const confirm = useConfirm()
  const briefsStore = useItemBriefsStore()
  return async (itemId: string): Promise<void> => {
    const ask = t('listing.flows.selfTest', { name: state.form.name })
    if (!(await confirm({ content: ask }))) return
    let result = await run(() => editorApi.selfTest(itemId, false))
    if (!result) return
    if (result.needConfirm) {
      const queue = { queue_length: result.queueLength }
      if (!(await confirm({ content: fillTemplate(state.env.ctx.texts.queueTooLong, queue) })))
        return
      result = await run(() => editorApi.selfTest(itemId, true))
      if (!result) return
    }
    briefsStore.invalidate([itemId])
    message.success(t('listing.flows.selfTestDone'))
  }
}

/**
 * 从项目页进入编辑页时：把项目打包上传为资源包、新建的组件保存后关联到项目、
 * 推送并自测时保存后提交机审自测；完成或返回时回到项目的平台页。
 */
export function useProjectLink(state: EditorState) {
  const router = useRouter()
  const { t } = useI18n()
  const { run } = useRequest()
  const selfTest = useSelfTest(state)
  const packing = ref(false)

  async function pack(): Promise<void> {
    const link = state.link
    if (!link || packing.value) return
    packing.value = true
    try {
      const upload = await run(
        () =>
          editorApi.uploadProjectPackage({
            projectId: link.projectId,
            componentId: state.itemId.value,
            ...packageCategory(state.form, state.env)
          }),
        t('editor.project.packed')
      )
      if (!upload) return
      state.planId.value = upload.planId
      state.form.pack = {
        ref: { kind: 'upload', uploadId: upload.uploadId },
        name: upload.fileName,
        addVersion: true
      }
    } finally {
      packing.value = false
    }
  }

  async function bind(itemId: string): Promise<void> {
    const link = state.link
    if (!link) return
    await run(
      () => editorApi.bindProject(link.projectId, itemId, state.planId.value),
      t('editor.project.bound')
    )
  }

  const { back, next } = navigation(router, state.link)

  /** 保存成功后：推送并自测时提交自测，然后打开下一个组件或返回。 */
  async function afterSave(): Promise<void> {
    const itemId = state.itemId.value
    if (state.link?.selfTestAfterSave && itemId) await selfTest(itemId)
    next()
  }

  return { packing, pack, bind, back, afterSave, skip: next }
}

/** 返回项目的平台页；一次推送多个组件时 next 打开下一个组件的编辑页，没有了就返回。 */
function navigation(router: Router, link: ProjectLink | null) {
  const back = (): void => {
    if (!link) return void router.push({ name: 'listing' })
    void router.push({
      name: 'projectDetail',
      params: { id: link.projectId },
      query: { tab: 'platform' }
    })
  }
  const next = (): void => {
    const [following, ...rest] = link?.queue ?? []
    if (!link || !following) return back()
    const query = {
      project: link.projectId,
      push: '1',
      ...(link.selfTestAfterSave ? { then: 'selftest' } : {}),
      ...(rest.length ? { queue: rest.join(',') } : {}),
      total: String(link.total)
    }
    void router.push({ name: 'listingEdit', params: { id: following }, query })
  }
  return { back, next }
}
