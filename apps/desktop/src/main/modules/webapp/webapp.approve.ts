import type { ReviewApproval } from '@workbench/nemc-api'
import type { WebappContext } from './webapp.context'

/**
 * 审核类动作与删除只在界面逐项确认后才会经 IPC 调用，这里为该次调用签发一次性审批凭证。
 * 传输层会核对凭证的组件 ID 与动作是否与请求路径一致，并且只能用一次。
 */
export const approve = (ctx: WebappContext, itemId: string, action: string): ReviewApproval =>
  ctx.deps.issueApproval({ channel: 'pe', itemId, action })
