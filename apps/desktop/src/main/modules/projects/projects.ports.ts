/** 项目模块需要的外部能力；实现由组合根注入（git、github、library 模块与 infra），模块之间不互相导入。 */
import type { Result } from '@workbench/shared'
import type { PlatformImageTarget } from '../../../shared/dto/listing'
import type { CloneProgress, ImportProgress, LibraryStatus } from '../../../shared/dto/projects'
import type { JsonStore } from '../../infra/json-store'
import type { Logger } from '../../infra/logger'
import type { McStudioLocator } from '../../infra/mcstudio-locator'
import type { ProjectIndexFile } from './projects.schema'
import type { DialogTitle } from '../../infra/file-dialogs'

export interface RepoStatusView {
  readonly isRepo: boolean
  readonly branch: string | null
  readonly changes: number
  readonly ahead: number
  readonly behind: number
  readonly hasCommits: boolean
  readonly remote: string | null
  readonly root: string | null
  readonly lastCommit: {
    readonly hash: string
    readonly subject: string
    readonly at: number
  } | null
  readonly files: readonly { readonly status: string; readonly path: string }[]
}

export interface RepoPort {
  status(dir: string): Promise<Result<RepoStatusView>>
  init(dir: string): Promise<Result<null>>
  commitAll(dir: string, message: string): Promise<Result<null>>
  setRemote(dir: string, url: string): Promise<Result<null>>
  removeRemote(dir: string): Promise<Result<null>>
  push(dir: string, token: string | null): Promise<Result<null>>
  clone(options: {
    url: string
    dest: string
    token: string | null
    onProgress?: (progress: CloneProgress) => void
    signal?: AbortSignal
  }): Promise<Result<null>>
}

interface GithubPort {
  token(): Promise<string | null>
  signedIn?(): Promise<boolean>
  createRepo(repo: {
    name: string
    private: boolean
    description: string
  }): Promise<Result<{ fullName: string; cloneUrl: string; htmlUrl: string }>>
}

/** 图片缩放与重新编码；无法识别的图片返回 null。 */
export interface ImagePort {
  encode(
    bytes: Uint8Array,
    options: { maxSide: number; format: 'png' | 'jpeg' }
  ): { bytes: Uint8Array; width: number; height: number } | null
}

interface LibraryPort {
  status(): Promise<LibraryStatus>
  paths(): Promise<Result<{ root: string; projects: string; index: string; tmp: string }>>
}

export interface ProjectsDeps {
  readonly library: LibraryPort
  /** 打开资源库中的项目索引文件。 */
  readonly openIndex: (file: string) => JsonStore<ProjectIndexFile>
  /** 当前可用 Git 的仓库操作；没有可用的 Git 时为 null。 */
  readonly repo: () => Promise<RepoPort | null>
  readonly github: GithubPort
  /** 当前平台账号的去重键与显示名；没有登录时为 null。 */
  readonly identity: () => Promise<{ platformKey: string; name: string } | null>
  readonly locateMcStudio: McStudioLocator
  readonly chooseDir: (title: DialogTitle) => Promise<Result<string>>
  /** 经系统对话框选择文件；extensions 不带点。 */
  readonly chooseFile: (
    title: DialogTitle,
    extensions: readonly string[]
  ) => Promise<Result<string>>
  /** 经系统对话框选择保存位置；extensions 不带点，第一个为默认。 */
  readonly chooseSave: (input: {
    title: DialogTitle
    defaultName: string
    extensions: readonly string[]
  }) => Promise<Result<string>>
  /** 平台组件的资源包、图标与轮播图（由 webapp 模块经开发者会话完成）。 */
  readonly platform: {
    download(componentId: string, dest: string): Promise<Result<{ fileName: string }>>
    componentImage(componentId: string, target?: PlatformImageTarget): Promise<Result<Uint8Array>>
    componentImages<K extends string>(
      componentId: string,
      targets: Readonly<Record<K, PlatformImageTarget>>
    ): Promise<Result<Record<K, Result<Uint8Array>>>>
  }
  readonly images: ImagePort
  readonly openPath: (path: string) => Promise<void>
  /** 用 VS Code 打开目录；没有安装时 find 返回 null。 */
  readonly editor: {
    find(): Promise<string | null>
    open(dir: string): Promise<Result<null>>
  }
  readonly trash: (path: string) => Promise<Result<null>>
  /** 开发测试的运行状态与停止能力（由 testing 模块经组合根注入）。 */
  readonly testing?: {
    hasRunning(projectId: string): boolean
    stopForProject(projectId: string): Promise<Result<null>>
  }
  readonly publish: (progress: ImportProgress) => void
  readonly publishClone: (progress: CloneProgress) => void
  readonly publishChanged?: (change: { projectId: string | null }) => void
  /** 写入 .mcwb/workbench.json 的 createdWith.workbench。 */
  readonly appVersion: string
  readonly logger: Logger
}
