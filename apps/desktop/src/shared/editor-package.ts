/** 编辑页资源包槽位的规则：主进程的上传校验与界面的说明、校验共用（docs/internal/platform/features/components.md §4.9.2）。 */
import type { EditorConsts, ImageSize, SubTypeConfig } from '@workbench/nemc-api'

const MAP = 1
const SKIN = 4
const LOBBY = 6
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg']

/** 资源包所属的类别；lobbySync 为已同步联机大厅的组件（资源包只收 zip）。 */
export interface PackageCategory {
  readonly priType: number | null
  readonly subType: number | null
  readonly lobbySync: boolean
}

/** 不是资源包的上传（证明截图、插图）不区分类别。 */
export const NO_CATEGORY: PackageCategory = { priType: null, subType: null, lobbySync: false }

export interface PackageRule {
  /** 次类别配置的 fp_type 显式为假值时不显示资源包。 */
  readonly visible: boolean
  readonly fpType: string
  /** 皮肤走非安全通道。 */
  readonly secure: boolean
  /** 允许的扩展名：小写、不带点。 */
  readonly extensions: readonly string[]
  /** 显示用的格式：平台原文中的 | 换成顿号。 */
  readonly formats: string
  readonly eqSize: readonly ImageSize[]
  readonly ltSize: ImageSize | null
  readonly gtSize: ImageSize | null
}

/** 次类别配置；联机大厅找不到时改查地图的次类别（同步了资源中心地图的联机大厅用地图类别）。 */
export function findSubType(
  consts: Pick<EditorConsts, 'subTypes'>,
  priType: number | null,
  subType: number | null
): SubTypeConfig | undefined {
  if (!priType || !subType) return undefined
  const found = consts.subTypes[String(priType)]?.find((s) => s.id === subType)
  if (found || priType !== LOBBY) return found
  const map = consts.subTypes[String(MAP)]?.find((s) => s.id === subType)
  return map && { ...map, lobby: true }
}

type PackageFields = 'fpType' | 'fileType' | 'fileTypes' | 'eqSize' | 'ltSize' | 'gtSize'

// 次类别没有配置时的缺省值
const DEFAULT_PACKAGE: Pick<SubTypeConfig, PackageFields> = {
  fpType: null,
  fileType: 'zip',
  fileTypes: ['zip'],
  eqSize: [],
  ltSize: null,
  gtSize: null
}

/** 资源包的通道、格式与宽高限制；没有配置时为 zip_package / zip。 */
export function packageRule(
  consts: Pick<EditorConsts, 'subTypes'>,
  category: PackageCategory
): PackageRule {
  const sub = findSubType(consts, category.priType, category.subType) ?? DEFAULT_PACKAGE
  const zipOnly = category.lobbySync
  return {
    visible: sub.fpType !== false,
    fpType: sub.fpType || 'zip_package',
    secure: category.priType !== SKIN,
    extensions: zipOnly ? ['zip'] : sub.fileTypes,
    formats: zipOnly ? 'zip' : sub.fileType.replace(/\|/g, '、'),
    eqSize: sub.eqSize,
    ltSize: sub.ltSize,
    gtSize: sub.gtSize
  }
}

/** 文件名最后一个点之后的部分（小写）；没有点时为整个文件名。 */
export const extensionOf = (fileName: string): string =>
  (fileName.split('.').pop() ?? '').toLowerCase()

export const acceptsPackage = (rule: PackageRule, fileName: string): boolean =>
  rule.extensions.includes(extensionOf(fileName))

/** 宽高限制只对 png、jpg、jpeg 文件生效。 */
export const isImagePackage = (fileName: string): boolean =>
  IMAGE_EXTENSIONS.includes(extensionOf(fileName))

/** 宽*高；多个尺寸用顿号连接。 */
export const sizeText = (sizes: readonly ImageSize[]): string =>
  sizes.map((s) => `${s.width}*${s.height}`).join('、')
