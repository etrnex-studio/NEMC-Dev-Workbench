/** 模拟审查的结果条目：形状与 @workbench/shared 的 ReviewFinding 相同，规则的阶段、错误码与等级取自规则表。 */
import type { ReviewFinding as SharedFinding } from '@workbench/shared'
import { REVIEW_RULES, type ReviewRuleId, type ReviewSeverity } from './rules'

/** 结果条目，规则 ID 收窄为规则表的键。 */
export type ReviewFinding = SharedFinding<ReviewRuleId>

interface FindingAt {
  readonly file?: string | null
  readonly line?: number | null
  readonly column?: number | null
  readonly params?: Readonly<Record<string, string | number>>
  /** 同一规则按情况取不同等级或错误码时覆盖规则表的默认值。 */
  readonly severity?: ReviewSeverity
  readonly code?: number | null
  readonly gap?: string | null
}

export function finding(rule: ReviewRuleId, at: FindingAt = {}): ReviewFinding {
  const spec = REVIEW_RULES[rule]
  return {
    rule,
    stage: spec.stage,
    severity: at.severity ?? spec.severity,
    code: at.code === undefined ? spec.code : at.code,
    file: at.file ?? null,
    projectFile: null,
    line: at.line ?? null,
    column: at.column ?? null,
    params: at.params ?? {},
    gap: at.gap ?? null
  }
}
