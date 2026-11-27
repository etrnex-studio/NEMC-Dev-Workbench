import type { IdentityStatus, PlatformAccount } from '@workbench/nemc-api'
import { ok, type Result } from '@workbench/shared'
import { vi } from 'vitest'
import type { JsonStore } from '../../../infra/json-store'
import type { Logger } from '../../../infra/logger'
import type { LoginSignal, LoginWindow } from '../../../windows/login-window'
import { emptyAccountsFile, type AccountsFile } from '../session.schema'

export const ID_A = '11111111-1111-4111-8111-111111111111'
export const ID_B = '22222222-2222-4222-8222-222222222222'
export const ID_NEW = '33333333-3333-4333-8333-333333333333'

export const account = (userId: string, nickname = `dev-${userId}`): PlatformAccount => ({
  userId,
  nickname,
  channel: 'domestic',
  subDeveloper: false
})

export const active = (a: PlatformAccount): Result<IdentityStatus> =>
  ok({ kind: 'active', account: a })

export function memoryStore(initial: AccountsFile = emptyAccountsFile()) {
  let saved = structuredClone(initial)
  const store: JsonStore<AccountsFile> = {
    read: async () => structuredClone(saved),
    write: async (value) => void (saved = structuredClone(value)),
    update: async (change) => void (saved = structuredClone(change(structuredClone(saved))))
  }
  return { store, saved: () => saved }
}

export const silentLogger: Logger = { debug() {}, info() {}, warn() {}, error() {} }

export function fakeSessions() {
  return {
    writeCookies: vi.fn(async () => undefined),
    copyCookies: vi.fn(async () => undefined),
    clear: vi.fn(async () => undefined),
    pruneOrphans: vi.fn(async () => 0)
  }
}

export function fakeWindow() {
  let listener: (signal: LoginSignal) => void = () => undefined
  const window: LoginWindow & { emit: (signal: LoginSignal) => void; closed: boolean } = {
    closed: false,
    onSignal: (l) => void (listener = l),
    close: () => {
      if (window.closed) return
      window.closed = true
      listener({ type: 'closed' })
    },
    emit: (signal) => listener(signal)
  }
  return window
}
