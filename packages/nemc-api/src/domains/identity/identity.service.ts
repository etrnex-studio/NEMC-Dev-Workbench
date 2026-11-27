import { fail, isOk, ok, type Result } from '@workbench/shared'
import {
  getMcConstants,
  getNewLevelSetting,
  getOwnLevel,
  getUserAuthInfo,
  getUserInfo
} from '../../endpoints/endpoints.gen'
import type { Transport } from '../../transport/transport'
import { restrictionFromStatus, toPlatformAccount } from './identity.mapper'
import type { AccountProfile, IdentityStatus } from './identity.types'
import { toAccountProfile } from './profile.mapper'

export interface IdentityService {
  /** 只读；会话失效时返回 unauthenticated。平台会在响应中续期 NTES_SESS。 */
  me(): Promise<Result<IdentityStatus>>
  /** 个人信息的可展示部分；users/me 失败时整体失败，其余接口失败时对应字段取默认值。 */
  profile(): Promise<Result<AccountProfile>>
}

export function createIdentityService(transport: Transport): IdentityService {
  return {
    async me() {
      const result = await transport.request({ method: 'GET', path: getUserInfo.path() })
      if (result.kind === 'rejected') {
        const restriction = restrictionFromStatus(result.code)
        return restriction ? ok({ kind: 'restricted', restriction }) : result
      }
      if (!isOk(result)) return result
      const account = toPlatformAccount(result.value)
      if (!account) return fail('unknown', '账号信息缺少 user_id', { code: 'identity_incomplete' })
      if (account.subDeveloper)
        return ok({ kind: 'restricted', restriction: 'subDeveloper', account })
      return ok({ kind: 'active', account })
    },
    async profile() {
      const get = (path: string) => transport.request({ method: 'GET', path })
      const [me, author, levelSetting, level, consts] = await Promise.all([
        get(getUserInfo.path()),
        get(getUserAuthInfo.path()),
        get(getNewLevelSetting.path()),
        get(getOwnLevel.path()),
        get(getMcConstants.path())
      ])
      if (!isOk(me)) return me
      const value = <T>(r: Result<T>) => (isOk(r) ? r.value : undefined)
      return ok(
        toAccountProfile({
          me: me.value,
          author: value(author),
          levelSetting: value(levelSetting),
          level: value(level),
          consts: value(consts)
        })
      )
    }
  }
}
