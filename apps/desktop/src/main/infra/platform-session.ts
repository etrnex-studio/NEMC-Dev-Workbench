import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { session, type Cookie, type CookiesSetDetails, type Session } from 'electron'
import type { CookiePair } from '@workbench/shared'
import {
  SESSION_COOKIE_DOMAIN,
  SESSION_COOKIE_URL,
  WEBAPP_ORIGIN,
  WEBAPP_ORIGIN_URLS,
  type FetchLike
} from '@workbench/nemc-api'

/** 每个账号一个持久分区；凭据只存在于分区中（docs/architecture/overview.md §2）。 */
export interface PlatformSessions {
  /** 返回分区名，同时为该分区装上安全策略。 */
  partitionFor(accountId: string): string
  fetchFor(accountId: string): FetchLike
  /** expiresAt 为秒级时间戳。 */
  writeCookies(accountId: string, cookies: readonly CookiePair[], expiresAt: number): Promise<void>
  copyCookies(fromId: string, toId: string): Promise<void>
  clear(accountId: string): Promise<void>
  /** 删除 accounts.json 中已不存在的账号留下的分区目录，只在启动时调用。 */
  pruneOrphans(knownIds: readonly string[]): Promise<number>
}

const PREFIX = 'nemc-account-'
const ORPHAN = /^nemc-account-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * 文件服务只接受网页端来源的请求（ADR-0013）：在会话层为这几个地址补上 Origin 与 Referer。
 * Chromium 不允许在请求参数里直接设置 Referer，所以放在这里；其余地址不受影响。
 */
function withWebappOrigin(ses: Session): void {
  ses.webRequest.onBeforeSendHeaders({ urls: [...WEBAPP_ORIGIN_URLS] }, (details, callback) => {
    const headers = {
      ...details.requestHeaders,
      Origin: WEBAPP_ORIGIN,
      Referer: `${WEBAPP_ORIGIN}/`
    }
    callback({ requestHeaders: headers })
  })
}

function harden(ses: Session): void {
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  ses.setPermissionCheckHandler(() => false)
  withWebappOrigin(ses)
}

function cookieToDetails(cookie: Cookie): CookiesSetDetails {
  const host = (cookie.domain ?? '').replace(/^\./, '')
  return {
    url: `https://${host}${cookie.path ?? '/'}`,
    name: cookie.name,
    value: cookie.value,
    domain: cookie.hostOnly ? undefined : cookie.domain,
    path: cookie.path,
    secure: cookie.secure,
    httpOnly: cookie.httpOnly,
    sameSite: cookie.sameSite,
    expirationDate: cookie.expirationDate
  }
}

async function writeCookies(
  ses: Session,
  cookies: readonly CookiePair[],
  expiresAt: number
): Promise<void> {
  for (const { name, value } of cookies) {
    const details: CookiesSetDetails = {
      url: SESSION_COOKIE_URL,
      domain: SESSION_COOKIE_DOMAIN,
      path: '/',
      name,
      value,
      secure: true,
      httpOnly: name === 'NTES_SESS',
      sameSite: 'no_restriction',
      expirationDate: expiresAt
    }
    // 底层错误可能带上 Cookie 原文，只保留名称
    await ses.cookies.set(details).catch(() => {
      throw new Error(`写入 Cookie 失败：${name}`)
    })
  }
}

async function copyCookies(from: Session, to: Session): Promise<void> {
  for (const cookie of await from.cookies.get({})) {
    await to.cookies.set(cookieToDetails(cookie)).catch(() => {
      throw new Error(`复制 Cookie 失败：${cookie.name}`)
    })
  }
}

export function createPlatformSessions(userDataDir: string): PlatformSessions {
  const hardened = new Set<string>()
  const sessionOf = (accountId: string): Session => {
    const ses = session.fromPartition(`persist:${PREFIX}${accountId}`)
    if (!hardened.has(accountId)) harden(ses)
    hardened.add(accountId)
    return ses
  }

  return {
    partitionFor(accountId) {
      sessionOf(accountId)
      return `persist:${PREFIX}${accountId}`
    },
    fetchFor(accountId) {
      const ses = sessionOf(accountId)
      // 默认带上会话 Cookie；调用方显式要求不带时（例如文件服务）尊重调用方
      return (url, init) => ses.fetch(url, { ...init, credentials: init?.credentials ?? 'include' })
    },
    writeCookies: (accountId, cookies, expiresAt) =>
      writeCookies(sessionOf(accountId), cookies, expiresAt),
    copyCookies: (fromId, toId) => copyCookies(sessionOf(fromId), sessionOf(toId)),
    async clear(accountId) {
      const ses = sessionOf(accountId)
      await ses.clearStorageData()
      await ses.clearCache()
    },
    async pruneOrphans(knownIds) {
      const dir = join(userDataDir, 'Partitions')
      const names = await readdir(dir).catch(() => [] as string[])
      const orphans = names.filter(
        (name) => ORPHAN.test(name) && !knownIds.includes(name.slice(PREFIX.length))
      )
      await Promise.all(
        orphans.map((name) => rm(join(dir, name), { recursive: true, force: true }))
      )
      return orphans.length
    }
  }
}
