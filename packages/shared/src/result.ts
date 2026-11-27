/**
 * 统一结果模型：平台调用与 IPC 调用都返回 Result，不让异常跨越模块或进程边界。
 * 失败分类的处理约定见 docs/conventions/engineering.md §8。
 */

/** 失败分类，各类的处理方式见 docs/conventions/engineering.md §8。 */
export type FailureKind = 'rejected' | 'unauthenticated' | 'unknown' | 'invalid' | 'internal'

export interface Failure {
  readonly kind: FailureKind
  /** 面向用户的说明；平台业务拒绝时为平台返回的 msg。 */
  readonly message: string
  /** 平台业务状态或内部错误码，便于定位；界面按它查本地化的说明。 */
  readonly code?: string
  /** 说明里的可变部分（路径、名称、退出码等），界面填进本地化的说明。 */
  readonly params?: FailureParams
  /** 平台响应携带的追踪 ID。 */
  readonly traceId?: string
}

export type FailureParams = Readonly<Record<string, string | number>>

export interface Ok<T> {
  readonly kind: 'ok'
  readonly value: T
}

export type Result<T> = Ok<T> | Failure

export function ok<T>(value: T): Ok<T> {
  return { kind: 'ok', value }
}

export function fail(
  kind: FailureKind,
  message: string,
  extra: Pick<Failure, 'code' | 'traceId' | 'params'> = {}
): Failure {
  return { kind, message, ...extra }
}

export function isOk<T>(result: Result<T>): result is Ok<T> {
  return result.kind === 'ok'
}

/** 成功时变换值，失败原样返回。 */
export function mapOk<T, U>(result: Result<T>, map: (value: T) => U): Result<U> {
  return isOk(result) ? ok(map(result.value)) : result
}
