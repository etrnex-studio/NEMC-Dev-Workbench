/** 资源包的上传：格式、通道与宽高限制取次类别配置（docs/internal/platform/features/components.md §4.9.2）。 */
import { readFile, rm, stat } from 'node:fs/promises'
import type { ImageSize } from '@workbench/nemc-api'
import { fail, isOk, mapOk, ok, type Failure, type Result } from '@workbench/shared'
import type {
  EditorUpload,
  PackageCategory,
  ProjectPackageUpload
} from '../../../../shared/dto/editor'
import {
  acceptsPackage,
  extensionOf,
  isImagePackage,
  packageRule,
  sizeText,
  type PackageRule
} from '../../../../shared/editor-package'
import type { WebappContext } from '../webapp.context'

const MB = 1024 * 1024
const PACKAGE_MAX = 2048 * MB
/** 拖入的资源包整个经 IPC 传输，上限低于对话框选择的 2048MB。 */
const DROP_PACKAGE_MAX = 512 * MB
// 项目打包得到 zip；子类别不收 zip 时按顺序改用其中同为 zip 结构的格式
const ZIP_LIKE = ['mcworld', 'mcpack', 'mcaddon', 'mctemplate']
const MIME: Readonly<Record<string, string>> = {
  zip: 'application/zip',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg'
}

export interface Picked {
  readonly bytes: Uint8Array
  readonly name: string
  readonly mime: string
}

export interface UploadSpec {
  readonly fpType: string
  readonly secure: boolean
}

/** 资源包上传用到的平台访问与通用的上传函数。 */
export interface PackageDeps {
  readonly ctx: WebappContext
  readonly send: (picked: Picked, spec: UploadSpec) => Promise<Result<EditorUpload>>
}

type PackageFile = { readonly bytes: Uint8Array; readonly name: string }

/** 当前类别的资源包规则；这个类别不上传资源包时失败。 */
async function ruleFor(deps: PackageDeps, category: PackageCategory): Promise<Result<PackageRule>> {
  const consts = await deps.ctx.gate.read((client) => client.editor.consts())
  if (!isOk(consts)) return consts
  const rule = packageRule(consts.value, category)
  if (!rule.visible) {
    return fail('invalid', '这个资源类别不上传资源包', { code: 'package_not_used' })
  }
  return ok(rule)
}

const formatList = (rule: PackageRule): string => rule.extensions.join('、')
const mimeOf = (name: string): string => MIME[extensionOf(name)] ?? 'application/octet-stream'
const specOf = (rule: PackageRule): UploadSpec => ({ fpType: rule.fpType, secure: rule.secure })

/** 依次检查小于、大于与固定尺寸（与网页端的顺序和文案一致）；固定尺寸符合其一即可。 */
function sizeProblem(rule: PackageRule, size: ImageSize): Failure | null {
  const { eqSize: eq, ltSize: lt, gtSize: gt } = rule
  if (lt && (size.width > lt.width || size.height > lt.height)) {
    return fail('invalid', '图片宽高超出限制', { code: 'image_over_limit', params: { ...lt } })
  }
  if (gt && (size.width < gt.width || size.height < gt.height)) {
    return fail('invalid', '图片宽高小于限制', { code: 'image_under_limit', params: { ...gt } })
  }
  const fits = eq.some((s) => s.width === size.width && s.height === size.height)
  if (!eq.length || fits) return null
  const sizes = sizeText(eq)
  return fail('invalid', `请上传固定大小图片，宽*高：${sizes}`, {
    code: 'image_fixed_size',
    params: { sizes }
  })
}

/** 图片包的宽高限制；没有限制时不读取尺寸。 */
function checkImage(deps: PackageDeps, rule: PackageRule, bytes: Uint8Array): Result<null> {
  if (!rule.eqSize.length && !rule.ltSize && !rule.gtSize) return ok(null)
  const size = deps.ctx.deps.imageSize(bytes)
  if (!size) return fail('invalid', '图片格式不支持', { code: 'bad_image' })
  return sizeProblem(rule, size) ?? ok(null)
}

/** 扩展名在列表里才上传（对话框的过滤器可以被绕过，选择的文件同样检查）。 */
function sendFile(
  deps: PackageDeps,
  rule: PackageRule,
  file: PackageFile
): Promise<Result<EditorUpload>> | Result<never> {
  if (!acceptsPackage(rule, file.name)) {
    const list = formatList(rule)
    return fail('invalid', `上传格式应为：${list}`, { code: 'file_type', params: { list } })
  }
  const image = isImagePackage(file.name) ? checkImage(deps, rule, file.bytes) : ok(null)
  if (!isOk(image)) return image
  return deps.send({ ...file, mime: mimeOf(file.name) }, specOf(rule))
}

/** 联机大厅的成就配置包：zip，3MB，普通通道（网页端的上传列表默认不走安全通道）。 */
const ACHIEVEMENT_RULE: PackageRule = {
  visible: true,
  fpType: 'zip_package',
  secure: false,
  extensions: ['zip'],
  formats: 'zip',
  eqSize: [],
  ltSize: null,
  gtSize: null
}
const ACHIEVEMENT_MAX = 3 * MB

export async function uploadAchievementConfig(
  deps: PackageDeps,
  dropped?: PackageFile
): Promise<Result<EditorUpload>> {
  if (dropped && dropped.bytes.byteLength > ACHIEVEMENT_MAX) {
    return fail('invalid', '成就配置包超过 3 MB', {
      code: 'file_too_large',
      params: { limit: '3 MB' }
    })
  }
  if (dropped) return sendFile(deps, ACHIEVEMENT_RULE, dropped)
  const picked = await deps.ctx.deps.dialogs.pick({
    title: 'achievementConfig',
    extensions: ACHIEVEMENT_RULE.extensions,
    maxBytes: ACHIEVEMENT_MAX
  })
  return isOk(picked) ? sendFile(deps, ACHIEVEMENT_RULE, picked.value) : picked
}

/** 资源包：经对话框选择，或界面拖入的文件（拖入时整个文件经 IPC 传来，上限更低）。 */
export async function uploadPackage(
  deps: PackageDeps,
  category: PackageCategory,
  dropped?: PackageFile
): Promise<Result<EditorUpload>> {
  const rule = await ruleFor(deps, category)
  if (!isOk(rule)) return rule
  if (dropped && dropped.bytes.byteLength > DROP_PACKAGE_MAX) {
    return fail('invalid', '拖入的资源包超过 512 MB，请点击选择文件', {
      code: 'drop_too_large',
      params: { limit: '512 MB' }
    })
  }
  if (dropped) return sendFile(deps, rule.value, dropped)
  const picked = await deps.ctx.deps.dialogs.pick({
    title: 'resourcePack',
    extensions: rule.value.extensions,
    maxBytes: PACKAGE_MAX
  })
  return isOk(picked) ? sendFile(deps, rule.value, picked.value) : picked
}

/** 项目打包得到的是 zip：收 zip 时保持 .zip，否则改用列表中第一个同为 zip 结构的格式。 */
function projectExtension(rule: PackageRule): string | null {
  if (rule.extensions.includes('zip')) return 'zip'
  return rule.extensions.find((e) => ZIP_LIKE.includes(e)) ?? null
}

/** 本地项目打包后上传：临时文件用完即删。 */
export async function uploadProjectPackage(
  deps: PackageDeps,
  input: { projectId: string; componentId: string | null } & PackageCategory
): Promise<Result<ProjectPackageUpload>> {
  const rule = await ruleFor(deps, input)
  if (!isOk(rule)) return rule
  const extension = projectExtension(rule.value)
  if (!extension) {
    return fail('invalid', '这个资源类别的资源包格式不能由项目打包上传', {
      code: 'project_package_type',
      params: { list: formatList(rule.value) }
    })
  }
  const built = await deps.ctx.deps.projectPackage(input.projectId, input.componentId)
  if (!isOk(built)) return built
  try {
    if ((await stat(built.value.file)).size > PACKAGE_MAX) {
      return fail('invalid', '打包后的资源包超过 2048 MB', {
        code: 'file_too_large',
        params: { limit: '2048 MB' }
      })
    }
    const name = `${built.value.fileName.replace(/\.zip$/i, '')}.${extension}`
    const buf = await readFile(built.value.file)
    const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
    const sent = await deps.send({ bytes, name, mime: mimeOf(name) }, specOf(rule.value))
    return mapOk(sent, (upload) => ({ ...upload, planId: built.value.planId }))
  } finally {
    await rm(built.value.file, { force: true })
  }
}
