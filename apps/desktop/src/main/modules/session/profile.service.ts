import type { AccountProfile, NemcClient } from '@workbench/nemc-api'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { AccountProfileView } from '../../../shared/dto/accounts'
import { htmlToText } from '../../infra/html-text'
import { safeImageUrl } from '../../infra/image-url'
import type { Logger } from '../../infra/logger'
import type { AccountsService } from './accounts.service'

export interface ProfileDeps {
  /** 账号对应的平台客户端；账号不存在时为 undefined。 */
  clientFor: (accountId: string) => Promise<NemcClient | undefined>
  accounts: Pick<AccountsService, 'setBadge'>
  logger: Logger
}

export interface ProfileService {
  /** 读取账号信息，并顺带更新账号列表中的头像与开发者等级。 */
  profile(accountId: string): Promise<Result<AccountProfileView>>
  /** 后台刷新头像与开发者等级，失败只记日志。 */
  refreshBadge(accountId: string): void
}

function toView(profile: AccountProfile): AccountProfileView {
  const { authorInfoHtml, ...rest } = profile
  return {
    ...rest,
    avatarUrl: safeImageUrl(profile.avatarUrl),
    authorInfo: htmlToText(authorInfoHtml)
  }
}

export function createProfileService(deps: ProfileDeps): ProfileService {
  async function profile(accountId: string): Promise<Result<AccountProfileView>> {
    const client = await deps.clientFor(accountId)
    if (!client) return fail('invalid', '账号不存在', { code: 'account_not_found' })
    const result = await client.identity.profile()
    if (!isOk(result)) return result
    const view = toView(result.value)
    await deps.accounts.setBadge(accountId, {
      avatarUrl: view.avatarUrl,
      developerLevel: view.developerLevel
    })
    return ok(view)
  }

  return {
    profile,
    refreshBadge(accountId) {
      void profile(accountId).then(
        (r) => !isOk(r) && deps.logger.info('session', `账号信息读取失败：${r.kind}`),
        () => deps.logger.warn('session', '账号信息读取异常')
      )
    }
  }
}
