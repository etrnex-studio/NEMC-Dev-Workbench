/**
 * 一次性审批凭证：界面逐项确认后签发，绑定（渠道, 组件, 动作），用一次即作废。
 * 规则见 docs/conventions/platform-safety.md §1。
 */
export interface ApprovalTarget {
  readonly channel: string
  readonly itemId: string
  readonly action: string
}

export interface ReviewApproval extends ApprovalTarget {
  readonly nonce: string
}

export interface ApprovalRegistry {
  issue(target: ApprovalTarget): ReviewApproval
  /** 校验并作废凭证；凭证未登记、已使用或与目标不一致时返回 false。 */
  consume(approval: ReviewApproval, target: ApprovalTarget): boolean
}

const sameTarget = (a: ApprovalTarget, b: ApprovalTarget): boolean =>
  a.channel === b.channel && a.itemId === b.itemId && a.action === b.action

export function createApprovalRegistry(
  newNonce: () => string = () => crypto.randomUUID()
): ApprovalRegistry {
  const pending = new WeakSet<ReviewApproval>()
  return {
    issue(target) {
      const approval = Object.freeze({ ...target, nonce: newNonce() })
      pending.add(approval)
      return approval
    },
    consume(approval, target) {
      if (!pending.has(approval) || !sameTarget(approval, target)) return false
      pending.delete(approval)
      return true
    }
  }
}
