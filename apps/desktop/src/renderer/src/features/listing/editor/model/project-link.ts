/** 从项目页进入编辑页：用项目打包的资源包推送、新建后关联到项目、保存后自测。 */
import { PROJECT_KINDS } from '@workbench/shared'
import type { PlatformDraftView } from '../../../../../../shared/dto/projects'
import type { EditorEnv, EditorForm } from './form'
import { lobbySubType } from './options'
import { PRI } from './visibility'

export interface ProjectLink {
  readonly projectId: string
  readonly name: string
  /** 项目封面（data: 地址）；没有时为空。 */
  readonly coverUrl: string
  /** 进入后立即打包上传（推送到已有组件）。 */
  readonly autoPack: boolean
  /** 保存成功后提交机审自测（推送并自测）。 */
  readonly selfTestAfterSave: boolean
  /** 一次推送多个组件时，之后还要依次打开的组件。 */
  readonly queue: readonly string[]
  /** 本次一共推送几个组件；只有一个时为 1。 */
  readonly total: number
}

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** 新建组件时预填：名称、详情（简介按行转为段落）与资源类别；联机大厅同时选好次类别。 */
export function prefillFromProject(
  form: EditorForm,
  draft: PlatformDraftView,
  env: EditorEnv
): void {
  form.name = draft.name
  const lines = draft.description.split(/\r?\n/).filter((line) => line.trim())
  if (lines.length) form.info = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')
  if (draft.type) form.priType = PROJECT_KINDS[draft.type].category
  if (form.priType === PRI.lobby) form.subType = lobbySubType(env)
}
