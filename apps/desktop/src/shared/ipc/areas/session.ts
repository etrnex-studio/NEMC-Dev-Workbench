/** session 模块的 IPC 契约：开发者平台账号的登录、切换与会话刷新。 */
import type {
  AccountProfileView,
  AccountsView,
  LoginOutcome,
  LoginProgress
} from '../../dto/accounts'

export interface SessionContract {
  'accounts:list': { request: null; response: AccountsView }
  'accounts:profile': { request: { id: string }; response: AccountProfileView }
  'accounts:switch': { request: { id: string }; response: AccountsView }
  'accounts:rename': { request: { id: string; alias: string | null }; response: AccountsView }
  'accounts:remove': { request: { id: string }; response: AccountsView }
  'session:refresh': { request: null; response: AccountsView }
  'login:cookie': { request: { header: string }; response: LoginOutcome }
  'login:official': { request: null; response: LoginOutcome }
  'login:demo': { request: null; response: LoginOutcome }
  'login:cancel': { request: null; response: null }
}

export const SESSION_CHANNELS = [
  'accounts:list',
  'accounts:profile',
  'accounts:switch',
  'accounts:rename',
  'accounts:remove',
  'session:refresh',
  'login:cookie',
  'login:official',
  'login:demo',
  'login:cancel'
] as const satisfies readonly (keyof SessionContract)[]

export interface SessionEvents {
  'session:changed': AccountsView
  'login:progress': LoginProgress
}

export const SESSION_EVENT_CHANNELS = [
  'session:changed',
  'login:progress'
] as const satisfies readonly (keyof SessionEvents)[]
