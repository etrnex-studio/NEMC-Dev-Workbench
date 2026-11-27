import { asArray, asRecord, readFlag, readNumber, readString, type Page } from '../../mapping/read'
import type {
  ContributionRankRow,
  ContributionStanding,
  ContributionTitle,
  CreditNotice,
  DeveloperClassStep,
  GradeConfig,
  LevelSetting,
  OwnLevel,
  RuleBreak,
  RuleBreakStatus
} from './developer.types'

const standing = (
  own: Readonly<Record<string, unknown>>,
  prefix: string
): ContributionStanding => ({
  tier: readNumber(own[`${prefix}_class`], -1),
  rank: readNumber(own[`${prefix}_rank`]),
  score: readNumber(own[`${prefix}_score`])
})

/** 网页端排行榜按 nickName 比对本人，接口实际返回 nickname，这里以 nickname 为准。 */
export function toOwnLevel(data: unknown): OwnLevel {
  const own = asRecord(data)
  return {
    nickname: readString(own['nickname']),
    classNo: readNumber(own['current_class']),
    level: readNumber(own['current_level']),
    totalExp: readNumber(own['total_exp']),
    expFloor: readNumber(own['exp_floor']),
    expCeiling: readNumber(own['exp_ceiling']),
    nextClassName: readString(own['next_class_name']),
    upgradeAchieved: readFlag(own['upgrade_class_achieve']),
    upgradeConditionHtml: readString(own['upgrade_class_condition']),
    contribution: standing(own, 'contribution'),
    netgame: {
      ...standing(own, 'contribution_netgame'),
      shown: readFlag(own['netgame_show_enable'])
    },
    contributionMonth: readString(own['contribution_month']),
    creditScore: readNumber(own['credit_score'])
  }
}

export function toLevelSetting(data: unknown): LevelSetting {
  const setting = asRecord(data)
  return {
    showPage: readFlag(setting['new_level_show_page']),
    tutorialUrl: readString(setting['new_level_tutorial_url'])
  }
}

/** items/mc_consts/ 的 developer_class；按阶、级排序。 */
export function toClassSteps(data: unknown): DeveloperClassStep[] {
  return asArray(asRecord(data)['developer_class'])
    .map((item) => {
      const step = asRecord(item)
      return {
        classNo: readNumber(step['class']),
        level: readNumber(step['level']),
        className: readString(step['class_name']),
        expCeiling: readNumber(step['exp_ceiling'])
      }
    })
    .sort((a, b) => a.classNo - b.classNo || a.level - b.level)
}

/** monthly_capacity_contribution 是 JSON 字符串；无法解析时按没有称号处理。 */
function contributionTitles(text: string): Record<string, ContributionTitle> {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return {}
  }
  return Object.fromEntries(
    Object.entries(asRecord(parsed)).map(([tier, value]) => {
      const title = asRecord(value)
      return [
        tier,
        { name: readString(title['name']), description: readString(title['description']) }
      ]
    })
  )
}

/** setting/common/?name=grade_config 的 setting 对象。 */
export function toGradeConfig(setting: unknown): GradeConfig {
  const s = asRecord(setting)
  return {
    baseRuleHtml: readString(s['base_grade_rule']),
    contributionTitles: contributionTitles(readString(s['monthly_capacity_contribution'])),
    contributionRuleHtml: readString(s['monthly_capacity_contribution_rule']),
    creditRuleHtml: readString(s['credit_score'])
  }
}

const page = <T>(data: unknown, map: (row: Readonly<Record<string, unknown>>) => T): Page<T> => {
  const body = asRecord(data)
  const items = asArray(body['data']).map((row) => map(asRecord(row)))
  return { items, total: readNumber(body['count'], items.length) }
}

export const toRankPage = (data: unknown): Page<ContributionRankRow> =>
  page(data, (row) => ({
    rank: readNumber(row['rank']),
    nickname: readString(row['nickname']),
    avatarUrl: readString(row['head_img']),
    score: readNumber(row['contribution_score'])
  }))

const RULE_BREAK_STATUS: Readonly<Record<string, RuleBreakStatus>> = {
  active: 'active',
  expire: 'expired'
}

export const toRuleBreakPage = (data: unknown): Page<RuleBreak> =>
  page(data, (row) => ({
    date: readString(row['date']),
    levelName: readString(row['rule_break_class']),
    descriptionHtml: readString(row['rule_break_description']),
    status: RULE_BREAK_STATUS[readString(row['status'])] ?? 'unknown'
  }))

export function toCreditNotice(data: unknown): CreditNotice {
  const spots = asRecord(data)
  const version = readNumber(spots['CREDIT_POINT_CONFIG_VERSION'], Number.NaN)
  const viewed = readNumber(spots['CREDIT_POINT_PAGE_VIEW'], Number.NaN)
  const both = !Number.isNaN(version) && !Number.isNaN(viewed)
  return { unread: both && version !== viewed, version: Number.isNaN(version) ? 0 : version }
}
