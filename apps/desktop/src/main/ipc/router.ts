/**
 * IPC 框架层：与业务无关，只负责 来源校验 → 参数校验 → 调用 → 结果序列化。
 * 业务路由在各模块的 *.ipc.ts 中用 defineRoute 定义，由 bootstrap 统一注册。
 */
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import type { ZodError, ZodType } from 'zod'
import { fail, type Result } from '@workbench/shared'
import type { IpcChannel, IpcRequest, IpcResponse } from '../../shared/ipc/contract'
import type { Logger } from '../infra/logger'
import { describeError, toFailure } from './errors'

type Awaitable<T> = T | Promise<T>

export interface Route<C extends IpcChannel> {
  channel: C
  schema: ZodType<IpcRequest<C>>
  handle: (request: IpcRequest<C>) => Awaitable<Result<IpcResponse<C>>>
}

export type AnyRoute = { [C in IpcChannel]: Route<C> }[IpcChannel]

/** 只为类型推断服务：让每条路由的请求与响应类型从契约表中推导出来。 */
export const defineRoute = <C extends IpcChannel>(route: Route<C>): Route<C> => route

export interface IpcRouterOptions {
  ipcMain: Pick<IpcMain, 'handle'>
  logger: Logger
  /** 只接受来自应用自身页面的调用。 */
  isTrustedSender: (url: string) => boolean
}

export interface IpcRouter {
  register(routes: readonly AnyRoute[]): void
}

type SenderEvent = Pick<IpcMainInvokeEvent, 'senderFrame'>
type Handler = (event: SenderEvent, raw: unknown) => Promise<Result<unknown>>

const MAX_ZOD_ISSUES = 10
const MAX_ZOD_CHARS = 1000
const MAX_ISSUE_CHARS = 240

const clamp = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max)}…` : text

function formatZodIssues(error: ZodError): string {
  const shown = error.issues
    .slice(0, MAX_ZOD_ISSUES)
    .map((issue) =>
      clamp(`${issue.path.map(String).join('.') || '(参数)'}: ${issue.message}`, MAX_ISSUE_CHARS)
    )
    .join('；')
  const suffix = error.issues.length > MAX_ZOD_ISSUES ? `（共 ${error.issues.length} 项）` : ''
  return `${clamp(shown, MAX_ZOD_CHARS - suffix.length)}${suffix}`
}

/** 校验参数并调用路由；IPC 与进程内的调用共用，异常只写日志。 */
async function invokeRoute(
  route: AnyRoute,
  raw: unknown,
  logger: Logger
): Promise<Result<unknown>> {
  const handle = route.handle as (request: unknown) => Awaitable<Result<unknown>>
  const parsed = route.schema.safeParse(raw)
  if (!parsed.success) {
    return fail('invalid', `参数校验失败：${route.channel}（${formatZodIssues(parsed.error)}）`, {
      code: 'invalid_request'
    })
  }
  try {
    return await handle(parsed.data)
  } catch (error) {
    logger.error('ipc', `${route.channel} 处理失败：${describeError(error)}`)
    return toFailure()
  }
}

/** 为一条路由生成 ipcMain.handle 的处理函数。 */
function createHandler(route: AnyRoute, options: IpcRouterOptions): Handler {
  return async (event, raw) => {
    if (!options.isTrustedSender(event.senderFrame?.url ?? '')) {
      options.logger.warn('ipc', `拒绝来自不受信任页面的调用：${route.channel}`)
      return fail('invalid', '调用来源不受信任', { code: 'untrusted_sender' })
    }
    return invokeRoute(route, raw, options.logger)
  }
}

export function createIpcRouter(options: IpcRouterOptions): IpcRouter {
  const registered = new Set<IpcChannel>()
  return {
    register(routes) {
      for (const route of routes) {
        if (registered.has(route.channel)) throw new Error(`IPC 通道重复注册：${route.channel}`)
        registered.add(route.channel)
        options.ipcMain.handle(route.channel, createHandler(route, options))
      }
    }
  }
}

/** 在主进程内调用已注册的路由（MCP 工具复用 IPC 的参数校验与实现）。 */
export type CallRoute = <C extends IpcChannel>(
  channel: C,
  request: IpcRequest<C>
) => Promise<Result<IpcResponse<C>>>

/** 进程内调用不经来源校验：只交给主进程自己的模块，不对外暴露。 */
export function createRouteCaller(routes: readonly AnyRoute[], logger: Logger): CallRoute {
  const table = new Map<IpcChannel, AnyRoute>(routes.map((route) => [route.channel, route]))
  return async <C extends IpcChannel>(channel: C, request: IpcRequest<C>) => {
    const route = table.get(channel)
    if (!route) return fail('internal', `没有注册的通道：${channel}`)
    return (await invokeRoute(route, request, logger)) as Result<IpcResponse<C>>
  }
}
