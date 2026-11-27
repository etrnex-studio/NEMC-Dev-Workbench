/** 开发包（开发版游戏客户端）的视图模型（docs/architecture/devpacks.md）。 */

/** ok 为可执行文件与清单齐全；incomplete 为缺可执行文件或清单中的文件；unknown 为没有清单。 */
export type DevPackStatus = 'ok' | 'incomplete' | 'unknown'

export type DevPackSourceKind = 'mcstudio' | 'custom'

export interface DevPackVersion {
  /** 版本目录名，例如 3.10.0.467018。 */
  readonly version: string
  readonly path: string
  readonly source: DevPackSourceKind
  readonly status: DevPackStatus
  /** patch.json 中的文件数；没有清单时为 null。 */
  readonly fileCount: number | null
  /** 清单中列出但不存在的文件数（只检查是否存在，不计算 MD5）。 */
  readonly missing: number
  readonly isDefault: boolean
  /** 与官方当前发布的最新版本相同；官方最新版本未知时总是 false。 */
  readonly isLatest: boolean
  /** 官方工作站开始了更新但还没有完成（current.json 与 patch.json 不一致）。 */
  readonly updating: boolean
}

export interface DevPackSource {
  readonly kind: DevPackSourceKind
  readonly path: string
  /** 官方工作站的下载目录是从注册表还是各盘根目录找到的；用户添加的目录为 user。 */
  readonly detectedBy: 'registry' | 'drive' | 'user'
  /** 目录当前是否存在。 */
  readonly present: boolean
}

/** 侧栏提示：none 未安装；update 本机有比默认版本更新的完整版本；attention 默认版本不完整或已不存在。 */
export type DevPackHint = 'none' | 'update' | 'attention'

export interface DevPacksOverview {
  /** 开发包是 Windows 程序；其他系统为 false，其余字段为空。 */
  readonly supported: boolean
  readonly sources: readonly DevPackSource[]
  /** 新版本在前。 */
  readonly versions: readonly DevPackVersion[]
  /** explicit 为 false 时是自动选择的最新完整版本。 */
  readonly defaultVersion: {
    readonly version: string
    readonly path: string
    readonly explicit: boolean
  } | null
  readonly hint: DevPackHint | null
  /** 启动时追加的参数（原样保存的文本，启动时按空格与引号拆分）。 */
  readonly launchArgs: string
  /**
   * 官方当前发布的最新版本；目前无法获取（官方版本列表的请求需要官方工作站内部生成的令牌），为 null。
   */
  readonly officialLatest: string | null
  /** 官方工作站正在下载的版本。 */
  readonly downloading: readonly string[]
  /** 找到了官方工作站，可以打开它检查更新与下载。 */
  readonly studioAvailable: boolean
}

export interface DevPackVerifyProgress {
  readonly path: string
  readonly done: number
  readonly total: number
}

export interface DevPackVerifyResult {
  readonly path: string
  readonly total: number
  /** 相对版本目录的路径，最多各列 50 个。 */
  readonly mismatched: readonly string[]
  readonly missing: readonly string[]
  readonly cancelled: boolean
}
