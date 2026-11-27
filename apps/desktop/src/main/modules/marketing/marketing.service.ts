import type { NemcClient } from '@workbench/nemc-api'
import { mapOk, type Result } from '@workbench/shared'
import type { AgreementText, MarketingContext } from '../../../shared/dto/marketing'
import type { FileDialogs } from '../../infra/file-dialogs'
import { htmlToText } from '../../infra/html-text'

type Call<T> = (client: NemcClient) => Promise<Result<T>>

/** 当前账号的平台读写门槛：由 session 模块提供、bootstrap 注入，写操作在其中记录日志。 */
export interface PlatformGate {
  read<T>(call: Call<T>): Promise<Result<T>>
  write<T>(endpoint: string, call: Call<T>): Promise<Result<T>>
  /** 当前账号是否为演示账号；没有登录时为 null。 */
  demo(): Promise<boolean | null>
}

export interface MarketingDeps {
  gate: PlatformGate
  dialogs: FileDialogs
  /** 读取图片的像素尺寸；无法识别时返回 null。 */
  imageSize: (bytes: Uint8Array) => { width: number; height: number } | null
}

export interface MarketingService {
  context(): Promise<MarketingContext>
  read<T>(call: Call<T>): Promise<Result<T>>
  /** endpoint 为平台端点名，用于日志。 */
  write<T>(endpoint: string, call: Call<T>): Promise<Result<T>>
  /** 协议正文转成纯文本后交给界面。 */
  agreement(type: string): Promise<Result<AgreementText>>
}

export function createMarketingService(gate: PlatformGate): MarketingService {
  return {
    async context() {
      const demo = await gate.demo()
      return demo === null ? { signedIn: false, demo: false } : { signedIn: true, demo }
    },
    read(call) {
      return gate.read(call)
    },
    write(endpoint, call) {
      return gate.write(endpoint, call)
    },
    async agreement(type) {
      const result = await gate.read((c) => c.agreements.get(type))
      return mapOk(result, (a) => ({ type, text: htmlToText(a.html) }))
    }
  }
}
