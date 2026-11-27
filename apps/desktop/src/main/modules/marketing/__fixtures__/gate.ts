import type { NemcClient } from '@workbench/nemc-api'
import { isOk, type Result } from '@workbench/shared'
import type { PlatformGate } from '../marketing.service'

/** 测试用门槛：按给定的当前账号直接调用，不记日志。 */
export function fakeGate(active: Result<{ client: NemcClient; demo: boolean }>): PlatformGate {
  return {
    read: (call) => (isOk(active) ? call(active.value.client) : Promise.resolve(active)),
    write: (_endpoint, call) =>
      isOk(active) ? call(active.value.client) : Promise.resolve(active),
    demo: async () => (isOk(active) ? active.value.demo : null)
  }
}
