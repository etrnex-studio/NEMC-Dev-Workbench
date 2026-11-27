/** 路径表达式的位置参数（对应前端压缩代码中的 e/t/n/i）。 */
export type PathArg = string | number | boolean

/** 业务板块，与 docs/internal/platform/README.md §7 的分类一致。 */
export type EndpointBoard =
  'commerce' | 'content' | 'files' | 'hosting' | 'identity' | 'jobs' | 'operations'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

/**
 * 端点目录中的一项。
 *
 * - `method` 为 null 表示无法从静态代码确定，调用方必须显式指定方法；
 * - `methodVerified` 为 false 表示方法按函数名推断，属于证据等级 C。
 */
export interface Endpoint {
  readonly board: EndpointBoard
  readonly name: string
  readonly method: HttpMethod | null
  readonly methodVerified: boolean
  readonly path: (...args: never[]) => string
}
