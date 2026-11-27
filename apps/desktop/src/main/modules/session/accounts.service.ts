import { createHash } from 'node:crypto'
import type { IdentityStatus, PlatformAccount } from '@workbench/nemc-api'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  AccountsView,
  AccountView,
  LoginMethod,
  LoginOutcome,
  SessionView
} from '../../../shared/dto/accounts'
import type { JsonStore } from '../../infra/json-store'
import type { Logger } from '../../infra/logger'
import type { PlatformSessions } from '../../infra/platform-session'
import type { Publish } from '../../ipc/events'
import type { AccountRecord, AccountsFile } from './session.schema'

export type CheckIdentity = (accountId: string) => Promise<Result<IdentityStatus>>

export interface AccountsDeps {
  store: JsonStore<AccountsFile>
  sessions: Pick<PlatformSessions, 'copyCookies' | 'clear' | 'pruneOrphans'>
  checkIdentity: CheckIdentity
  publish: Publish
  logger: Logger
  now?: () => number
  /** 会话确认有效后调用，用于刷新头像与开发者等级。 */
  onActive?: (accountId: string) => void
}

export interface AccountsService {
  /** 启动时调用：清理残留分区，检查当前账号的会话。 */
  start(): Promise<void>
  view(): Promise<AccountsView>
  switchTo(id: string): Promise<Result<AccountsView>>
  rename(id: string, alias: string | null): Promise<Result<AccountsView>>
  /** 只清除本地分区：调用平台注销会让浏览器中的同一会话一起失效。 */
  remove(id: string): Promise<Result<AccountsView>>
  /** 重新检查当前账号的会话。 */
  refresh(): Promise<AccountsView>
  /** 登录校验通过后建立账号；同一平台账号已存在时把会话合并到原账号。 */
  register(id: string, method: LoginMethod, account: PlatformAccount): Promise<LoginOutcome>
  record(id: string): Promise<AccountRecord | undefined>
  /** 当前账号；没有账号或当前账号已不存在时为 undefined。 */
  activeRecord(): Promise<AccountRecord | undefined>
  /** 更新账号列表中显示的头像与开发者等级；没有变化时不写盘。 */
  setBadge(id: string, badge: { avatarUrl: string; developerLevel: string }): Promise<void>
}

interface Ctx {
  deps: AccountsDeps
  now: () => number
  status: Map<string, SessionView>
  file?: AccountsFile
  writing: Promise<void>
}

export function toSessionView(result: Result<IdentityStatus>, checkedAt: number): SessionView {
  if (isOk(result)) {
    const value = result.value
    if (value.kind === 'active') return { state: 'active', checkedAt }
    return { state: 'restricted', restriction: value.restriction, checkedAt }
  }
  return { state: result.kind === 'unauthenticated' ? 'expired' : 'unknown', checkedAt }
}

export function platformKey(account: PlatformAccount): string {
  return createHash('sha256')
    .update(`nemc-workbench/account:${account.channel}:${account.userId}`)
    .digest('hex')
}

const notFound = (): Result<never> => fail('invalid', '账号不存在', { code: 'account_not_found' })
const short = (id: string): string => id.slice(0, 8)

function accountView(record: AccountRecord, session: SessionView | undefined): AccountView {
  const { platformKey: _key, ...rest } = record
  return {
    ...rest,
    name: record.alias ?? record.nickname,
    session: session ?? { state: 'unknown' },
    avatarUrl: record.avatarUrl ?? '',
    developerLevel: record.developerLevel ?? ''
  }
}

async function load(ctx: Ctx): Promise<AccountsFile> {
  return (ctx.file ??= await ctx.deps.store.read())
}

function snapshot(ctx: Ctx, file: AccountsFile): AccountsView {
  return {
    activeId: file.activeId,
    accounts: file.accounts.map((record) => accountView(record, ctx.status.get(record.id)))
  }
}

async function announce(ctx: Ctx): Promise<AccountsView> {
  const view = snapshot(ctx, await load(ctx))
  ctx.deps.publish('session:changed', view)
  return view
}

/** 写盘按顺序排队，避免并发写同一个临时文件。 */
async function commit(ctx: Ctx, next: AccountsFile): Promise<AccountsView> {
  ctx.file = next
  ctx.writing = ctx.writing.catch(() => undefined).then(() => ctx.deps.store.write(next))
  await ctx.writing
  return announce(ctx)
}

function updateRecord(file: AccountsFile, id: string, patch: Partial<AccountRecord>): AccountsFile {
  return { ...file, accounts: file.accounts.map((r) => (r.id === id ? { ...r, ...patch } : r)) }
}

async function check(ctx: Ctx, id: string): Promise<void> {
  ctx.status.set(id, { state: 'checking' })
  await announce(ctx)
  const result = await ctx.deps.checkIdentity(id)
  const session = toSessionView(result, ctx.now())
  ctx.status.set(id, session)
  ctx.deps.logger.info('session', `账号 ${short(id)} 会话状态：${session.state}`)
  const file = await load(ctx)
  if (!isOk(result) || result.value.kind !== 'active' || !file.accounts.some((r) => r.id === id)) {
    return void (await announce(ctx))
  }
  const { nickname, channel } = result.value.account
  await commit(ctx, updateRecord(file, id, { nickname, channel }))
  ctx.deps.onActive?.(id)
}

async function setBadge(
  ctx: Ctx,
  id: string,
  badge: { avatarUrl: string; developerLevel: string }
): Promise<void> {
  const file = await load(ctx)
  const record = file.accounts.find((r) => r.id === id)
  if (!record) return
  if (record.avatarUrl === badge.avatarUrl && record.developerLevel === badge.developerLevel) return
  await commit(ctx, updateRecord(file, id, badge))
}

async function switchTo(ctx: Ctx, id: string): Promise<Result<AccountsView>> {
  const file = await load(ctx)
  if (!file.accounts.some((r) => r.id === id)) return notFound()
  const view = await commit(ctx, {
    ...updateRecord(file, id, { lastUsedAt: ctx.now() }),
    activeId: id
  })
  // 切换时总是重新检查：“有效”可能已经过时，检查通过后丢弃该账号缓存的客户端（onActive）
  if (ctx.status.get(id)?.state !== 'checking') void check(ctx, id)
  return ok(view)
}

async function rename(ctx: Ctx, id: string, alias: string | null): Promise<Result<AccountsView>> {
  const file = await load(ctx)
  if (!file.accounts.some((r) => r.id === id)) return notFound()
  return ok(await commit(ctx, updateRecord(file, id, { alias: alias?.trim() || null })))
}

async function remove(ctx: Ctx, id: string): Promise<Result<AccountsView>> {
  const file = await load(ctx)
  const record = file.accounts.find((r) => r.id === id)
  if (!record) return notFound()
  // 演示账号没有会话分区
  if (record.method !== 'demo') await ctx.deps.sessions.clear(id)
  ctx.status.delete(id)
  const accounts = file.accounts.filter((r) => r.id !== id)
  const fallback = [...accounts].sort((a, b) => b.lastUsedAt - a.lastUsedAt)[0]?.id ?? null
  const activeId = file.activeId === id ? fallback : file.activeId
  const view = await commit(ctx, { ...file, accounts, activeId })
  ctx.deps.logger.info('session', `已移除账号 ${short(id)} 并清除本地会话`)
  if (activeId && activeId !== file.activeId) void check(ctx, activeId)
  return ok(view)
}

async function register(
  ctx: Ctx,
  id: string,
  login: { method: LoginMethod; account: PlatformAccount }
): Promise<LoginOutcome> {
  const file = await load(ctx)
  const key = platformKey(login.account)
  const existing = file.accounts.find((r) => r.platformKey === key)
  const now = ctx.now()
  const { nickname, channel } = login.account
  let next: AccountsFile
  if (existing) {
    if (login.method !== 'demo') {
      await ctx.deps.sessions.copyCookies(id, existing.id)
      await ctx.deps.sessions.clear(id)
    }
    next = updateRecord(file, existing.id, {
      nickname,
      channel,
      method: login.method,
      lastUsedAt: now
    })
  } else {
    const record = { id, nickname, channel, alias: null, method: login.method, platformKey: key }
    next = { ...file, accounts: [...file.accounts, { ...record, createdAt: now, lastUsedAt: now }] }
  }
  const accountId = existing?.id ?? id
  ctx.status.set(accountId, { state: 'active', checkedAt: now })
  await commit(ctx, { ...next, activeId: accountId })
  ctx.deps.onActive?.(accountId)
  ctx.deps.logger.info(
    'session',
    `登录完成：账号 ${short(accountId)}，${existing ? '合并' : '新增'}`
  )
  return { accountId, isNew: !existing }
}

async function start(ctx: Ctx): Promise<void> {
  const file = await load(ctx)
  const ids = file.accounts.map((r) => r.id)
  const pruned = await ctx.deps.sessions.pruneOrphans(ids)
  if (pruned) ctx.deps.logger.info('session', `已清理 ${pruned} 个残留的会话分区`)
  if (file.activeId && !ids.includes(file.activeId)) await commit(ctx, { ...file, activeId: null })
  else if (file.activeId) await check(ctx, file.activeId)
}

export function createAccountsService(deps: AccountsDeps): AccountsService {
  const ctx: Ctx = {
    deps,
    now: deps.now ?? Date.now,
    status: new Map(),
    writing: Promise.resolve()
  }
  return {
    start: () => start(ctx),
    view: async () => snapshot(ctx, await load(ctx)),
    switchTo: (id) => switchTo(ctx, id),
    rename: (id, alias) => rename(ctx, id, alias),
    remove: (id) => remove(ctx, id),
    refresh: async () => {
      const { activeId } = await load(ctx)
      if (activeId) await check(ctx, activeId)
      return snapshot(ctx, await load(ctx))
    },
    register: (id, method, account) => register(ctx, id, { method, account }),
    record: async (id) => (await load(ctx)).accounts.find((r) => r.id === id),
    activeRecord: async () => {
      const file = await load(ctx)
      return file.accounts.find((r) => r.id === file.activeId)
    },
    setBadge: (id, badge) => setBadge(ctx, id, badge)
  }
}
