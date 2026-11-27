import { mapOk, type Result } from '@workbench/shared'
import type { ReviewApproval } from '../../approval/approval'
import type { RequestOptions } from '../../transport/transport'

/** 审核类动作附上界面确认后签发的一次性凭证；传输层核对它与路径中的组件和动作一致。 */
export const withApproval = (approval?: ReviewApproval): Pick<RequestOptions, 'approval'> =>
  approval ? { approval: { token: approval, target: approval } } : {}

export const mapResult = <T, U>(result: Result<T>, fn: (value: T) => U): Result<U> =>
  mapOk(result, (v) => fn(v))

export const toNull = (result: Result<unknown>): Result<null> => mapResult(result, () => null)
