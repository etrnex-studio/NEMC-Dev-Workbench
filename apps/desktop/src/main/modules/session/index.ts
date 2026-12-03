/** session 模块：平台登录、多账号与会话状态。 */
import { createApprovalRegistry, createNemcClient, type NemcClient } from '@workbench/nemc-api'
import { createDemoPlatform } from '@workbench/nemc-api/demo'
import { fail, ok, type Result } from '@workbench/shared'
import type { JsonStore } from '../../infra/json-store'
import type { Logger } from '../../infra/logger'
import type { PlatformSessions } from '../../infra/platform-session'
import type { Publish } from '../../ipc/events'
import type { LoginWindow } from '../../windows/login-window'
import { createAccountsService } from './accounts.service'
import { createGateFactory } from './gate.service'
import { createLoginService } from './login.service'
import { createProfileService } from './profile.service'
import type { AccountsFile } from './session.schema'
import { sessionRoutes } from './session.ipc'

export { accountsFileSchema, emptyAccountsFile } from './session.schema'

export interface SessionModuleDeps {
  store: JsonStore<AccountsFile>
  sessions: PlatformSessions
  openLoginWindow: (accountId: string) => LoginWindow
  publish: Publish
  logger: Logger
}

/** 当前账号的平台客户端；demo 为 true 时请求由内置演示平台应答。 */
interface ActiveClient {
  readonly client: NemcClient
  readonly demo: boolean
}

/** 当前账号的去重键（平台账号 ID 的哈希）与显示名；项目绑定用它派生 accountKey，不使用账号 ID 本身。 */
async function activeIdentity(accounts: {
  activeRecord(): Promise<
    { platformKey: string; alias: string | null; nickname: string } | undefined
  >
}): Promise<{ platformKey: string; name: string } | null> {
  const record = await accounts.activeRecord()
  return record ? { platformKey: record.platformKey, name: record.alias ?? record.nickname } : null
}

function createLazyDemoClient(
  approvals: ReturnType<typeof createApprovalRegistry>
): () => NemcClient {
  let cached: NemcClient | null = null
  return () => {
    if (!cached) {
      cached = createNemcClient({ fetch: createDemoPlatform().fetch, approvals, readCache: true })
    }
    return cached
  }
}

export function createSessionModule(deps: SessionModuleDeps) {
  // 审批凭证由界面确认后签发，所有账号的客户端共用一个登记处
  const approvals = createApprovalRegistry()
  const getDemoClient = createLazyDemoClient(approvals)
  // 会话检查用不带缓存的新客户端：users/me 同时负责续期会话
  const partitionClient = (accountId: string): NemcClient =>
    createNemcClient({ fetch: deps.sessions.fetchFor(accountId), approvals })
  // 页面请求用每个账号一个带读缓存的客户端；账号重新激活（切换、重新登录）时丢弃
  const cachedClients = new Map<string, NemcClient>()
  const cachedClient = (accountId: string): NemcClient => {
    let client = cachedClients.get(accountId)
    if (!client) {
      client = createNemcClient({
        fetch: deps.sessions.fetchFor(accountId),
        approvals,
        readCache: true
      })
      cachedClients.set(accountId, client)
    }
    return client
  }

  const clientFor = async (accountId: string): Promise<NemcClient | undefined> => {
    const record = await accounts.record(accountId)
    if (!record) return undefined
    return record.method === 'demo' ? getDemoClient() : cachedClient(accountId)
  }
  const accounts = createAccountsService({
    ...deps,
    checkIdentity: async (accountId) => {
      const record = await accounts.record(accountId)
      const client = record?.method === 'demo' ? getDemoClient() : partitionClient(accountId)
      return client.identity.me()
    },
    onActive: (accountId) => {
      cachedClients.delete(accountId)
      return profiles.refreshBadge(accountId)
    }
  })
  const profiles = createProfileService({ clientFor, accounts, logger: deps.logger })
  const login = createLoginService({
    ...deps,
    checkIdentity: (accountId) => partitionClient(accountId).identity.me(),
    checkDemoIdentity: () => getDemoClient().identity.me(),
    register: accounts.register
  })

  async function activeClient(): Promise<Result<ActiveClient>> {
    const record = await accounts.activeRecord()
    if (!record) return fail('unauthenticated', '没有登录的账号', { code: 'signed_out' })
    const demo = record.method === 'demo'
    return ok({ client: demo ? getDemoClient() : cachedClient(record.id), demo })
  }

  return {
    routes: sessionRoutes(accounts, login, profiles),
    activeIdentity: () => activeIdentity(accounts),
    start: () => accounts.start(),
    issueApproval: approvals.issue,
    /** 当前账号的平台读写门槛；scope 为写操作日志的分类。 */
    gate: createGateFactory({ activeClient, logger: deps.logger })
  }
}
