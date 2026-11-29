/** 资源库与本地项目的 IPC 契约；项目一律以 ID 指定，界面不直接传入文件路径。 */
import type {
  AppearanceChange,
  ArchivePlanView,
  ImportChoiceInput,
  WorldChange,
  WorldSettingsInput,
  CloneProgress,
  CreateProjectInput,
  ImportProgress,
  ImportSummary,
  LibraryStatus,
  McStudioScanView,
  ProjectCard,
  ProjectDetail,
  ProjectInfoChange,
  ProjectLinkView,
  ProjectPacksChange,
  ExportFormat,
  PlatformDraftView,
  ProjectsOverview,
  RegisterPlanView,
  UuidPlanView
} from '../../dto/projects'

type Id = { id: string }

export interface ProjectsContract {
  'library:status': { request: null; response: LibraryStatus }
  /** 在建议的位置建立资源库。 */
  'library:confirm': { request: null; response: LibraryStatus }
  /** 经系统对话框选择位置建立资源库。 */
  'library:choose': { request: null; response: LibraryStatus }
  'library:open-folder': { request: null; response: null }
  'projects:overview': { request: null; response: ProjectsOverview }
  'projects:get': { request: Id; response: ProjectDetail }
  /** 与 get 相同，但不记为一次打开（项目页右侧面板使用）。 */
  'projects:peek': { request: Id; response: ProjectDetail }
  'projects:create': { request: CreateProjectInput; response: ProjectCard }
  /** 经系统对话框选择文件夹，生成原位置登记的计划。 */
  'projects:plan-register': { request: null; response: RegisterPlanView }
  'projects:register': { request: ImportChoiceInput; response: ProjectCard }
  /**
   * 经系统对话框选择 .mcaddon / .mcpack / .mcworld / .mctemplate / .zip，解压到资源库的 tmp/ 并识别；
   * componentId 不为 null 时导入后关联该平台组件（平台下载失败时改用本地压缩包）。
   */
  'projects:plan-archive': { request: { componentId: string | null }; response: ArchivePlanView }
  /** 下载平台组件当前的资源包并识别；导入后自动关联该组件。 */
  'projects:platform-fetch': { request: { componentId: string }; response: ArchivePlanView }
  'projects:import-archive': { request: ImportChoiceInput; response: ProjectCard }
  /** 中止正在进行的克隆；临时目录随后删除。 */
  'projects:clone-cancel': { request: null; response: null }
  'projects:clone': { request: { url: string }; response: ProjectCard }
  /** choose 为 true 时经对话框选择目录，否则使用自动检测到的官方工作站下载目录。 */
  'projects:mcstudio-scan': { request: { choose: boolean }; response: McStudioScanView }
  'projects:mcstudio-import': {
    request: { keys: string[]; initGit: boolean }
    response: ImportSummary
  }
  /** 只从工作台移除登记，不动文件。 */
  'projects:remove': { request: Id; response: null }
  /** 资源库内的项目移到系统回收站；confirmName 必须与项目名一致，stopRunning 为 true 时先停止正在运行的开发测试。 */
  'projects:delete': {
    request: Id & { confirmName: string; stopRunning?: boolean }
    response: null
  }
  'projects:relocate': { request: Id; response: ProjectCard }
  /** 按登记信息重新写入标记（workbench.json）。 */
  'projects:repair': { request: Id; response: ProjectCard }
  'projects:open-folder': { request: Id; response: null }
  /** 用 VS Code 打开项目目录（需要检测到 VS Code）。 */
  'projects:open-editor': { request: Id; response: null }
  /** 平台组件 ID → 关联的本地项目（上架列表的悬浮卡片）。 */
  'projects:links': { request: null; response: Record<string, ProjectLinkView[]> }
  'projects:git-init': { request: Id; response: ProjectDetail }
  'projects:git-commit': { request: Id & { message: string }; response: ProjectDetail }
  /** 推送当前分支到 origin；GitHub 令牌只经环境变量交给本次推送。 */
  'projects:git-push': { request: Id; response: ProjectDetail }
  'projects:github-publish': {
    request: Id & { name: string; private: boolean }
    response: ProjectDetail
  }
  /** planId 为在工作台中新建这个组件时推送所用的 UUID 设置（editor:upload-project-package 返回）。 */
  'projects:bind': {
    request: Id & { componentId: string; planId: string | null }
    response: ProjectDetail
  }
  'projects:unbind': { request: Id & { componentId: string }; response: ProjectDetail }
  /** 封面与背景；图片经系统对话框选择或从关联的组件下载，写入 .mcwb/images。 */
  'projects:appearance': { request: Id & { change: AppearanceChange }; response: ProjectDetail }
  /** 名称、简介与标签（.mcwb）；改名不移动目录。 */
  'projects:update-info': { request: Id & ProjectInfoChange; response: ProjectDetail }
  /** 各包 manifest 的名称、描述、最低引擎版本与统一的版本号。 */
  'projects:update-packs': { request: Id & ProjectPacksChange; response: ProjectDetail }
  /** 重新识别项目里的包，更新 .mcwb 的包列表（登记后增删了包时使用）。 */
  'projects:rescan-packs': { request: Id; response: ProjectDetail }
  /** 在容器（世界类）或项目根按模板新建一个包，并更新包列表。 */
  'projects:pack-add': {
    request: Id & { kind: 'behavior' | 'resource'; name: string; folder: string }
    response: ProjectDetail
  }
  /** 移除一个包：文件夹移到回收站，从 .mcwb 与包列表中删掉。 */
  'projects:pack-remove': { request: Id & { path: string }; response: ProjectDetail }
  /** 按项目的包更新 world_behavior_packs.json / world_resource_packs.json。 */
  'projects:pack-lists-sync': { request: Id; response: ProjectDetail }
  /** 重新生成一个包的 UUID 之前的预览：要改写的文件、其他项目的依赖与推送设置的重置（只读）。 */
  'projects:uuid-plan': { request: Id & { path: string }; response: UuidPlanView }
  /** 重新生成包的 header 与模块 UUID；others 为确认一起改写依赖的其他项目。 */
  'projects:uuid-regenerate': {
    request: Id & { path: string; others: string[] }
    response: ProjectDetail
  }
  /** 修改世界（level.dat 与 levelname.txt）；写前备份。 */
  'projects:world-update': { request: Id & WorldChange; response: ProjectDetail }
  /** 给还没有世界的世界类项目创建世界。 */
  'projects:world-create': {
    request: Id & { settings: WorldSettingsInput }
    response: ProjectDetail
  }
  /** 更换世界图标（world_icon.jpeg）：选择图片，或用项目封面。 */
  'projects:world-icon': { request: Id & { source: 'file' | 'cover' }; response: ProjectDetail }
  /** 从包列表中删掉一条。 */
  'projects:world-list-remove': {
    request: Id & { kind: 'behavior' | 'resource'; uuid: string }
    response: ProjectDetail
  }
  /** 设置 Git 远程（origin）；url 为 null 时移除。 */
  'projects:set-remote': { request: Id & { url: string | null }; response: ProjectDetail }
  /** 添加前置：记在 .mcwb，并把对方包的 UUID 写进本项目 manifest 的 dependencies。 */
  'projects:relation-add': { request: Id & { target: string }; response: ProjectDetail }
  'projects:relation-remove': { request: Id & { target: string }; response: ProjectDetail }
  /** 经系统对话框选择位置，打包导出。 */
  'projects:export': {
    request: Id & { format: ExportFormat }
    response: { path: string; bytes: number }
  }
  /** 新建平台组件时预填的名称、简介、类型与封面。 */
  'projects:platform-draft': { request: Id; response: PlatformDraftView }
  'projects:uuid-per-component': { request: Id & { enabled: boolean }; response: ProjectDetail }
  /** 第一次推送前选择：沿用源码 UUID，或为这个组件生成自己的一套。 */
  'projects:binding-uuids': {
    request: Id & { componentId: string; mode: 'source' | 'mapped' }
    response: ProjectDetail
  }
}

export interface ProjectsEvents {
  'projects:import-progress': ImportProgress
  'projects:clone-progress': CloneProgress
  'projects:changed': { projectId: string | null }
}

export const PROJECTS_CHANNELS = [
  'library:status',
  'library:confirm',
  'library:choose',
  'library:open-folder',
  'projects:overview',
  'projects:get',
  'projects:peek',
  'projects:create',
  'projects:plan-register',
  'projects:register',
  'projects:plan-archive',
  'projects:platform-fetch',
  'projects:import-archive',
  'projects:clone',
  'projects:clone-cancel',
  'projects:mcstudio-scan',
  'projects:mcstudio-import',
  'projects:remove',
  'projects:delete',
  'projects:relocate',
  'projects:repair',
  'projects:open-folder',
  'projects:open-editor',
  'projects:links',
  'projects:git-init',
  'projects:git-commit',
  'projects:git-push',
  'projects:github-publish',
  'projects:bind',
  'projects:unbind',
  'projects:appearance',
  'projects:update-info',
  'projects:update-packs',
  'projects:rescan-packs',
  'projects:pack-add',
  'projects:pack-remove',
  'projects:pack-lists-sync',
  'projects:uuid-plan',
  'projects:uuid-regenerate',
  'projects:world-update',
  'projects:world-create',
  'projects:world-icon',
  'projects:world-list-remove',
  'projects:set-remote',
  'projects:relation-add',
  'projects:relation-remove',
  'projects:export',
  'projects:platform-draft',
  'projects:uuid-per-component',
  'projects:binding-uuids'
] as const satisfies readonly (keyof ProjectsContract)[]

export const PROJECTS_EVENT_CHANNELS = [
  'projects:import-progress',
  'projects:clone-progress',
  'projects:changed'
] as const satisfies readonly (keyof ProjectsEvents)[]
