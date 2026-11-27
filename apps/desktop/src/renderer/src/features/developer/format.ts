/** 开发者中心的显示规则：信用状态、称号键、数字格式。 */

export type CreditLevel = 'excellent' | 'good' | 'poor'

/** 12 分信用极好，6–11 分信用良好，6 分以下信用极差。 */
export function creditLevel(score: number): CreditLevel {
  if (score >= 12) return 'excellent'
  return score >= 6 ? 'good' : 'poor'
}

/** 能力贡献称号（网页端常量）；-1 或未知档位显示“暂无结果”。 */
export const tierKey = (tier: number): string =>
  tier >= 1 && tier <= 5
    ? `developer.contribution.tiers.t${tier}`
    : 'developer.contribution.tiers.none'

const integer = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 })

export const formatExp = (n: number): string => integer.format(n)
