/** 资源库与本地项目的视图模型（docs/architecture/project-management.md）。 */
import type { Failure, ProjectType } from '@workbench/shared'
import type { PlatformImageRef } from './listing'

export interface LibraryStatus {
  /** 是否已经确认资源库位置；false 时 path 是建议的位置。 */
  readonly configured: boolean
  readonly path: string
  /** 资源库清单（library.json）是否存在。 */
  readonly exists: boolean
}

/** 项目类型与各类型的档案在 @workbench/shared（project-kinds.ts）。 */
export type { ExportFormat, ProjectType } from '@workbench/shared'

/** 项目目录与标记的检查结果（项目管理设计 §5.2）。 */
export type ProjectHealth = 'ok' | 'missing_dir' | 'missing_marker' | 'mismatch'

export interface ProjectPackView {
  readonly path: string
  readonly kind: 'behavior' | 'resource'
  readonly name: string
  /** manifest header 的描述。 */
  readonly description: string
  readonly uuid: string
  /** 例如 1.0.0。 */
  readonly version: string
  /** manifest 的 min_engine_version，例如 1.18.0；没有时为空字符串。 */
  readonly minEngine: string
  /** manifest 中以 UUID 声明的依赖与要求的最低版本。 */
  readonly dependencies: readonly { readonly uuid: string; readonly version: string }[]
}

/** 项目之间的关系：from 以 to 为前置。workbench 为在工作台中添加（记在 .mcwb），manifest 为按依赖识别。 */
export interface ProjectRelationView {
  readonly from: string
  readonly to: string
  readonly type: 'depends'
  readonly source: 'workbench' | 'manifest'
  /** manifest 中要求的最低版本；没有时为空字符串。 */
  readonly constraint: string
  /** 被依赖的项目满足版本要求。 */
  readonly ok: boolean
}

/** 记在 .mcwb 中、但本机没有登记的前置项目。 */
export interface MissingRelationView {
  readonly from: string
  /** 对方的项目 ID。 */
  readonly project: string
  readonly name: string
  /** 对方仓库的 https 地址；不知道时为 null。 */
  readonly repo: string | null
}

/** 封面与背景的当前设置（菜单用）；auto 为没有设置。 */
export interface ProjectAppearanceView {
  readonly cover: 'auto' | 'pack' | 'image' | 'gradient'
  readonly background: 'cover' | 'image'
  /** 项目里有包图标（pack_icon.png）。 */
  readonly hasPackIcon: boolean
}

interface ProjectGitSummary {
  readonly isRepo: boolean
  readonly branch: string | null
  readonly changes: number
  /** 项目目录位于上层仓库中（仓库根目录不是项目目录）。 */
  readonly nested: boolean
}

export interface ProjectCard {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly type: ProjectType | null
  /** library 在资源库内；external 为原位置登记的外部目录。 */
  readonly location: 'library' | 'external'
  readonly path: string
  readonly health: ProjectHealth
  readonly packCount: number
  readonly version: string | null
  readonly tags: readonly string[]
  readonly bindingCount: number
  /** 绑定的平台组件 ID。 */
  readonly componentIds: readonly string[]
  /** 包的类型（行为包、资源包），按出现顺序去重。 */
  readonly packKinds: readonly ('behavior' | 'resource')[]
  /** 封面图片（.mcwb 中的封面或包图标）的 data: 地址；为空时用 coverPreset 号渐变。 */
  readonly iconUrl: string
  /** 预设渐变封面的序号。 */
  readonly coverPreset: number
  /** 背景图的 data: 地址；为空时用封面效果。 */
  readonly backgroundUrl: string
  readonly appearance: ProjectAppearanceView
  /** 没有可用的 Git、或目录不可用时为 null。 */
  readonly git: ProjectGitSummary | null
  /** 项目目录最近的修改时间（标记文件或包目录），用于按时间分组。 */
  readonly modifiedAt: number | null
  readonly addedAt: number
  readonly openedAt: number | null
}

interface ProjectFileChange {
  /** porcelain 状态，例如 M、A、D、R、??。 */
  readonly status: string
  readonly path: string
}

interface ProjectGitDetail extends ProjectGitSummary {
  readonly ahead: number
  readonly behind: number
  readonly hasCommits: boolean
  readonly remote: string | null
  /** 仓库根目录；嵌套在上层仓库时与项目目录不同。 */
  readonly root: string | null
  readonly lastCommit: {
    readonly hash: string
    readonly subject: string
    readonly at: number
  } | null
  /** 项目目录内未提交的改动，最多 50 条。 */
  readonly files: readonly ProjectFileChange[]
}

export interface ProjectBindingView {
  readonly channel: 'pe'
  readonly componentId: string
  /** 绑定记录的账号与当前登录账号一致。 */
  readonly mine: boolean
  /** 推送时的 UUID：source 沿用源码，mapped 已有这个组件自己的一套，unset 还没推送过。 */
  readonly uuids: 'source' | 'mapped' | 'unset'
}

/** 本项目的一个前置：present 为本机已登记。 */
export interface ProjectPrerequisiteView {
  readonly project: string
  readonly name: string
  readonly repo: string | null
  readonly present: boolean
  readonly source: 'workbench' | 'manifest'
}

/** 世界启用的一个包（world_behavior_packs.json / world_resource_packs.json 的一项）。 */
export interface WorldPackView {
  readonly kind: 'behavior' | 'resource'
  readonly uuid: string
  readonly version: string
  /** 项目里有这个包时为它的名称，否则为 null。 */
  readonly name: string | null
  /** 条目里的 type 字段（工作台写入时为 Addon）；没有时为 null。 */
  readonly type: string | null
}

/** level.dat 的摘要与信息页可以修改的字段。 */
export interface WorldLevelView {
  readonly name: string | null
  /** 0 生存、1 创造、2 冒险、6 旁观。 */
  readonly gameType: number | null
  /** 0 和平、1 简单、2 普通、3 困难。 */
  readonly difficulty: number | null
  /** 0 旧版有限、1 无限、2 平坦。 */
  readonly generator: number | null
  readonly seed: string | null
  readonly lastOpenedWith: string | null
  readonly minimumClient: string | null
  readonly lastPlayed: number | null
  readonly cheats: boolean | null
  /** 常用游戏规则（键为 level.dat 中的字段名）。 */
  readonly rules: Readonly<Record<string, boolean>>
  /** 实验性玩法的开关（键为 level.dat 中的字段名）。 */
  readonly experiments: Readonly<Record<string, boolean>>
}

/** 新建世界的设置。 */
export interface WorldSettingsInput {
  readonly gameType: number
  readonly difficulty: number
  /** 1 无限、2 平坦。 */
  readonly generator: number
  /** 64 位种子的十进制文本；null 为随机。 */
  readonly seed: string | null
  readonly cheats: boolean
}

/** 信息页对世界的修改；没给的不改。种子与世界类型只能在世界还没进入过时修改。 */
export interface WorldChange {
  readonly name?: string
  readonly gameType?: number
  readonly difficulty?: number
  readonly cheats?: boolean
  readonly rules?: Readonly<Record<string, boolean>>
  readonly experiments?: Readonly<Record<string, boolean>>
  readonly seed?: string
  readonly generator?: number
}

/** 世界类项目（地图、联机大厅）的世界信息；读取失败的字段为 null。 */
export interface WorldInfoView {
  /** 世界目录（相对项目根，`.` 为项目根）；没有找到世界时为 null。 */
  readonly path: string | null
  /** levelname.txt 中的世界名称。 */
  readonly levelName: string | null
  readonly level: WorldLevelView | null
  /** 世界还没在游戏里进入过（db/ 为空）：可以改种子与世界类型。 */
  readonly neverEntered: boolean
  readonly hasIcon: boolean
  readonly packs: readonly WorldPackView[]
}

export interface ProjectDetail extends ProjectCard {
  readonly packs: readonly ProjectPackView[]
  readonly gitDetail: ProjectGitDetail | null
  readonly bindings: readonly ProjectBindingView[]
  /** 是否可以“创建 GitHub 仓库并推送”（已登录 GitHub、已是仓库且没有远程）。 */
  readonly canPublishGithub: boolean
  /** 是否检测到 VS Code。 */
  readonly editorAvailable: boolean
  /** 直接的前置项目（.mcwb 中记录的与 manifest 识别到的）。 */
  readonly prerequisites: readonly ProjectPrerequisiteView[]
  /** 开发测试时一起装载的前置（逐层展开，只含本机已登记的项目）。 */
  readonly testWith: readonly string[]
  /** 推送时为每个组件使用各自的一套 UUID。 */
  readonly uuidPerComponent: boolean
  /** 包的 UUID 变了，各组件推送的 UUID 设置已重置，还有组件没有重新选择。 */
  readonly uuidsReset: boolean
  /** 世界信息：只有地图与联机大厅有，其他类型为 null。 */
  readonly world: WorldInfoView | null
}

export interface ProjectsOverview {
  readonly library: LibraryStatus
  readonly projects: readonly ProjectCard[]
  readonly relations: readonly ProjectRelationView[]
  readonly missing: readonly MissingRelationView[]
  /** 是否有可用的 Git（设置 › 版本控制）。 */
  readonly gitAvailable: boolean
  readonly githubSignedIn: boolean
  /** 是否检测到 VS Code，用于“在 VS Code 中打开”。 */
  readonly editorAvailable: boolean
}

/** 上架列表中关联到某个平台组件的本地项目（悬浮卡片）。 */
export interface ProjectLinkView {
  readonly id: string
  readonly name: string
  readonly type: ProjectType | null
  readonly version: string | null
  readonly branch: string | null
  readonly changes: number
  readonly iconUrl: string
  readonly coverPreset: number
  readonly location: 'library' | 'external'
  readonly health: ProjectHealth
}

export interface CreateProjectInput {
  readonly name: string
  readonly description: string
  readonly type: ProjectType
  /** 模板中的标识符前缀，小写字母、数字与下划线。 */
  readonly namespace: string
  readonly includeBehavior: boolean
  readonly includeResource: boolean
  readonly initGit: boolean
  /** 世界类项目的世界设置；其他类型为 null。 */
  readonly world: WorldSettingsInput | null
}

/** 原位置登记的计划：确认之前不写任何文件；确认后只写入 workbench.json（按需初始化 .git）。 */
export interface RegisterPlanView {
  readonly planId: string
  readonly path: string
  readonly name: string
  readonly type: ProjectType | null
  readonly packs: readonly ProjectPackView[]
  readonly hasWorld: boolean
  /** 世界名称（来自 levelname.txt）；没有时为 null。 */
  readonly worldName: string | null
  readonly alreadyProject: boolean
  readonly alreadyRepo: boolean
  /** 文件夹位于上层仓库中时为该仓库的根目录；此时不再初始化嵌套仓库。 */
  readonly repoRoot: string | null
  readonly warnings: readonly string[]
}

/** 确认登记或导入：type 为用户改选的类型，null 时按识别结果。 */
export interface ImportChoiceInput {
  readonly planId: string
  readonly name: string
  readonly initGit: boolean
  readonly type: ProjectType | null
}

/** 压缩包导入（或从平台组件下载后）的计划：解压与识别已在主进程完成。 */
export interface ArchivePlanView {
  readonly planId: string
  readonly fileName: string
  readonly name: string
  readonly type: ProjectType | null
  readonly packs: readonly ProjectPackView[]
  readonly hasWorld: boolean
  /** 世界名称（来自 levelname.txt）；没有时为 null。 */
  readonly worldName: string | null
  /** 来自平台组件时为组件 ID，导入后自动关联。 */
  readonly componentId: string | null
  readonly warnings: readonly string[]
}

export interface McStudioWorkView {
  readonly key: string
  readonly name: string
  /** MC Studio 的类型名，例如 AddOn、Map。 */
  readonly typeName: string
  readonly type: ProjectType | null
  /** 不支持导入的原因；可以导入时为 null。 */
  readonly unsupported: string | null
  readonly updatedAt: number | null
  /** 官方编辑器中有未保存的改动。 */
  readonly unsaved: boolean
  readonly customDirMissing: boolean
  readonly contentDir: string
  /** 作品目录已是 Git 仓库：导入时连同历史与远程一起保留，不再重新初始化。 */
  readonly hasGit: boolean
}

export interface McStudioScanView {
  readonly root: string
  readonly detectedBy: 'registry' | 'drive' | 'user'
  readonly works: readonly McStudioWorkView[]
}

/** 克隆进度：阶段与百分比（来自 git clone --progress）。 */
export interface CloneProgress {
  readonly phase: 'counting' | 'compressing' | 'receiving' | 'resolving' | 'checkout' | 'other'
  readonly percent: number
}

/** 失败的说明：主进程的原文，以及界面按它本地化的失败码与参数。 */
type ImportFailure = Pick<Failure, 'message' | 'code' | 'params'>

export interface ImportProgress extends ImportFailure {
  readonly key: string
  readonly state: 'copying' | 'done' | 'failed'
  readonly done: number
  readonly total: number
}

export interface ImportSummary {
  readonly imported: readonly ProjectCard[]
  readonly failed: readonly (ImportFailure & { readonly key: string; readonly name: string })[]
}

/** 项目封面与背景的修改；file 经系统对话框选择，platform 从关联的组件下载图标、轮播图、推广图或视频封面。 */
export type AppearanceChange =
  | { readonly target: 'cover'; readonly source: 'file' | 'pack' | 'default' }
  | { readonly target: 'cover'; readonly source: 'gradient'; readonly preset: number }
  | {
      readonly target: 'cover'
      readonly source: 'platform'
      readonly componentId: string
      /** 指定平台图片来源；省略时取组件图标（槽位 5）。 */
      readonly image?: PlatformImageRef
    }
  | { readonly target: 'background'; readonly source: 'file' | 'default' }
  | {
      readonly target: 'background'
      readonly source: 'platform'
      readonly componentId: string
      /** 指定平台图片来源（轮播图、首页轮播推广图或视频封面）；省略时取第一张可用轮播图。 */
      readonly image?: PlatformImageRef
    }

/** 项目信息的修改（.mcwb）；省略的字段不变。 */
export interface ProjectInfoChange {
  readonly name?: string
  readonly description?: string
  readonly tags?: readonly string[]
  /** 只能在同一类内切换（地图 ⇄ 联机大厅，附加包 ⇄ 材质包）。 */
  readonly type?: ProjectType
}

/** 包的修改（manifest）：version 对所有包一起改；packs 按包的路径改名称、描述与最低引擎版本。版本写作 x.y.z。 */
export interface ProjectPacksChange {
  readonly version?: string
  readonly packs?: readonly {
    readonly path: string
    readonly name?: string
    readonly description?: string
    readonly minEngine?: string
  }[]
}

/** 另一个项目里引用了原 UUID 的 manifest（相对那个项目根的路径）。 */
export interface UuidPlanProject {
  readonly id: string
  readonly name: string
  readonly files: readonly string[]
}

/** 重新生成一个包的 UUID 之前的预览：会改写哪些文件、其他项目的依赖改不改。 */
export interface UuidPlanView {
  readonly path: string
  readonly name: string
  readonly uuid: string
  /** 一起换掉的模块 UUID 个数。 */
  readonly modules: number
  /** 本项目里随之改写的文件（相对项目根）：这个包与依赖它的包的 manifest、包列表。 */
  readonly files: readonly string[]
  /** 推送的 UUID 设置会被重置的组件数。 */
  readonly resets: number
  /** 依赖这个包的其他项目：确认后一起改写。 */
  readonly others: readonly UuidPlanProject[]
  /** 本机仍有包使用原 UUID，这些项目的依赖不改。 */
  readonly kept: readonly UuidPlanProject[]
  /** 仍使用原 UUID 的包：项目名称与包的路径。 */
  readonly holders: readonly { readonly project: string; readonly path: string }[]
}

/** 新建平台组件时预填的内容。 */
export interface PlatformDraftView {
  readonly name: string
  readonly description: string
  readonly type: ProjectType | null
  /** 封面图片的 data: 地址；没有时为空。 */
  readonly coverUrl: string
}
