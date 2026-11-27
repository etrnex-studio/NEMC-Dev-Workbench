import type { ApprovalTarget, NemcClient, ReviewApproval } from '@workbench/nemc-api'
import type { Result } from '@workbench/shared'
import type { FileDialogs } from '../../infra/file-dialogs'
import type { Logger } from '../../infra/logger'

type Call<T> = (client: NemcClient) => Promise<Result<T>>

/** 当前账号的平台读写门槛：由 session 模块提供、bootstrap 注入，写操作在其中记录日志。 */
export interface PlatformGate {
  read<T>(call: Call<T>): Promise<Result<T>>
  write<T>(endpoint: string, call: Call<T>): Promise<Result<T>>
  /** 当前账号是否为演示账号；没有登录时为 null。 */
  demo(): Promise<boolean | null>
}

export interface WebappDeps {
  gate: PlatformGate
  logger: Logger
  dialogs: FileDialogs
  /** 读取图片的像素尺寸；无法识别时返回 null。 */
  imageSize: (bytes: Uint8Array) => { width: number; height: number } | null
  /** 当前账号的去重键与显示名；上传凭证按它区分账号。没有登录时为 null。 */
  identity: () => Promise<{ platformKey: string; name: string } | null>
  /** 把本地项目打包到临时文件（由 projects 模块完成）；componentId 为 null 表示新建组件。 */
  projectPackage: (
    projectId: string,
    componentId: string | null
  ) => Promise<Result<{ file: string; fileName: string; planId: string | null }>>
  /** 下载平台 CDN 上的图片（只接受平台图片域名）。 */
  fetchImage: (url: string) => Promise<Result<Uint8Array>>
  /** 签发一次性审批凭证（删除等动作在界面确认后才签发），与平台客户端共用同一个登记处。 */
  issueApproval: (target: ApprovalTarget) => ReviewApproval
}

/** 各功能区的路由共用：平台访问门槛与外部依赖。 */
export interface WebappContext {
  readonly gate: PlatformGate
  readonly deps: WebappDeps
}
