import type { NemcClient } from '@workbench/nemc-api'
import { fail, isOk, type Result } from '@workbench/shared'
import type { PlatformGate } from '../webapp.context'

type Active = Result<{ client: NemcClient; demo: boolean }>

/** 测试用门槛：按给定的当前账号直接调用，不记日志。 */
export function fakeGate(active: Active): PlatformGate {
  return {
    read: (call) => (isOk(active) ? call(active.value.client) : Promise.resolve(active)),
    write: (_endpoint, call) =>
      isOk(active) ? call(active.value.client) : Promise.resolve(active),
    demo: async () => (isOk(active) ? active.value.demo : null)
  }
}

export const signedOut = (): Active =>
  fail('unauthenticated', '没有登录的账号', { code: 'signed_out' })
