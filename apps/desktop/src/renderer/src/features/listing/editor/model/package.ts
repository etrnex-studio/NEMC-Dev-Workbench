import {
  acceptsPackage,
  isImagePackage,
  packageRule,
  type PackageCategory,
  type PackageRule
} from '../../../../../../shared/editor-package'
import type { EditorEnv, EditorForm } from './form'

/** 资源包的类别：主类别、次类别与是否同步（is_sync）都取表单（网页端按表单当前值决定格式）。 */
export const packageCategory = (form: EditorForm, _env: EditorEnv): PackageCategory => ({
  priType: form.priType,
  subType: form.subType,
  lobbySync: form.lobby.sync
})

export const formPackageRule = (form: EditorForm, env: EditorEnv): PackageRule =>
  packageRule(env.ctx.consts, packageCategory(form, env))

/**
 * 资源包的格式不在当前列表里时返回当前规则：新上传的随时检查；
 * 原有的只在改了类别后检查（网页端在格式变化时才检查）。
 */
export function packageMismatch(form: EditorForm, env: EditorEnv): PackageRule | null {
  const pack = form.pack
  if (!pack) return null
  const item = env.item
  const unchanged = item !== null && item.priType === form.priType && item.subType === form.subType
  if (pack.ref.kind === 'keep' && unchanged) return null
  const rule = formPackageRule(form, env)
  return acceptsPackage(rule, pack.name) ? null : rule
}

const limitsOf = (rule: PackageRule): string =>
  JSON.stringify([rule.eqSize, rule.ltSize, rule.gtSize])

/** 换类别后宽高限制变了：新上传的图片包按旧限制校验过，清空后重新上传（网页端同样清空）。 */
export function dropStaleImagePack(form: EditorForm, env: EditorEnv, before: PackageRule): void {
  const pack = form.pack
  if (!pack || pack.ref.kind !== 'upload' || !isImagePackage(pack.name)) return
  if (limitsOf(before) !== limitsOf(formPackageRule(form, env))) form.pack = null
}
