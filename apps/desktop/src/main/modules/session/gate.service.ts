import type { NemcClient } from '@workbench/nemc-api'
import { isOk, type Result } from '@workbench/shared'
import type { Logger } from '../../infra/logger'
import { writeOutcome } from '../../infra/write-log'

type Call<T> = (client: NemcClient) => Promise<Result<T>>

/** 访问当前账号的平台：读写都直接发出；写操作记录端点名与结果。 */
export interface PlatformGate {
  read<T>(call: Call<T>): Promise<Result<T>>
  /** endpoint 为平台端点名，用于日志。 */
  write<T>(endpoint: string, call: Call<T>): Promise<Result<T>>
  /** 当前账号是否为演示账号；没有登录时为 null。 */
  demo(): Promise<boolean | null>
}

export interface GateDeps {
  activeClient: () => Promise<Result<{ readonly client: NemcClient; readonly demo: boolean }>>
  logger: Logger
}

/** 按日志分类（webapp、marketing 等）创建门槛；各功能共用同一个当前账号。 */
export function createGateFactory(deps: GateDeps): (scope: string) => PlatformGate {
  return (scope) => ({
    async read(call) {
      const active = await deps.activeClient()
      return isOk(active) ? call(active.value.client) : active
    },
    async write(endpoint, call) {
      const active = await deps.activeClient()
      if (!isOk(active)) return active
      const result = await call(active.value.client)
      deps.logger.info(scope, writeOutcome(endpoint, result, active.value.demo))
      return result
    },
    async demo() {
      const active = await deps.activeClient()
      return isOk(active) ? active.value.demo : null
    }
  })
}
