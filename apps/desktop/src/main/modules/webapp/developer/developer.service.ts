import {
  PLATFORM_LOGIN_URL,
  type CreditNotice,
  type DeveloperClassStep,
  type GradeConfig,
  type LevelSetting,
  type OwnLevel,
  type Page,
  type RuleBreak
} from '@workbench/nemc-api'
import { isOk, ok, type Result } from '@workbench/shared'
import type {
  ContributionView,
  DateParts,
  DeveloperBadge,
  DeveloperOverview,
  LevelView,
  RankRowView,
  RuleBreakView
} from '../../../../shared/dto/developer'
import { htmlToText } from '../../../infra/html-text'
import { safeImageUrl } from '../../../infra/image-url'
import type { WebappContext } from '../webapp.context'
import { isTopClass, levelProgress, levelScale, levelTitle } from './developer.level'

// “我要申述”打开网页端的开发者问题反馈页，其中有“信用分扣除申诉”类型
const APPEAL_URL = new URL('/#/feedbackModal?target=browser', PLATFORM_LOGIN_URL).toString()

const valueOr = <T>(result: Result<T>, fallback: T): T => (isOk(result) ? result.value : fallback)

function toLevelView(own: OwnLevel, steps: readonly DeveloperClassStep[]): LevelView {
  const top = isTopClass(own)
  return {
    classNo: own.classNo,
    level: own.level,
    className: steps.find((s) => s.classNo === own.classNo)?.className ?? '',
    title: levelTitle(own, steps),
    totalExp: own.totalExp,
    expCeiling: own.expCeiling,
    ...levelProgress(own),
    topClass: top,
    scale: levelScale(own, steps),
    next: top
      ? null
      : {
          className: own.nextClassName,
          achieved: own.upgradeAchieved,
          condition: htmlToText(own.upgradeConditionHtml)
        }
  }
}

/** 统计月份按网页端截取第 0–3 位与第 5–6 位。 */
const toMonth = (text: string) =>
  text.length >= 7 ? { year: text.slice(0, 4), month: text.slice(5, 7) } : null

function toContributionView(own: OwnLevel, grade: GradeConfig | null): ContributionView {
  const { contribution, netgame } = own
  return {
    tier: contribution.tier,
    title: grade?.contributionTitles[String(contribution.tier)]?.name ?? null,
    rank: contribution.rank,
    score: contribution.score,
    month: toMonth(own.contributionMonth),
    tabTier: netgame.shown && netgame.score > contribution.score ? netgame.tier : contribution.tier
  }
}

interface OverviewParts {
  readonly demo: boolean
  readonly own: OwnLevel
  readonly steps: readonly DeveloperClassStep[]
  readonly setting: LevelSetting | null
  readonly grade: GradeConfig | null
  readonly notice: CreditNotice | null
}

function toOverview(p: OverviewParts): DeveloperOverview {
  return {
    demo: p.demo,
    hidden: p.setting ? !p.setting.showPage : false,
    nickname: p.own.nickname,
    tutorialUrl: p.setting?.tutorialUrl ?? '',
    appealUrl: p.demo ? '' : APPEAL_URL,
    level: toLevelView(p.own, p.steps),
    contribution: toContributionView(p.own, p.grade),
    credit: { score: p.own.creditScore, unread: p.notice?.unread ?? false }
  }
}

/** 违规日期能识别为 YYYY-MM-DD 开头时拆成年月日，界面按“YYYY年M月D日”显示。 */
function toDateParts(text: string): DateParts | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text.trim())
  if (!match) return null
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
}

const toRuleBreakView = (row: RuleBreak): RuleBreakView => ({
  date: toDateParts(row.date),
  dateText: row.date,
  levelName: row.levelName,
  description: htmlToText(row.descriptionHtml),
  status: row.status
})

async function loadOverview(ctx: WebappContext): Promise<Result<DeveloperOverview | null>> {
  const demo = await ctx.gate.demo()
  if (demo === null) return ok(null)
  return ctx.gate.read(async ({ developer: d }) => {
    const [own, steps, setting, grade, notice] = await Promise.all([
      d.ownLevel(),
      d.classSteps(),
      d.levelSetting(),
      d.gradeConfig(),
      d.creditNotice()
    ])
    if (!isOk(own)) return own
    return ok(
      toOverview({
        demo,
        own: own.value,
        steps: valueOr(steps, []),
        setting: valueOr<LevelSetting | null>(setting, null),
        grade: valueOr<GradeConfig | null>(grade, null),
        notice: valueOr<CreditNotice | null>(notice, null)
      })
    )
  })
}

export interface DeveloperPageService {
  overview(): Promise<Result<DeveloperOverview | null>>
  badge(): Promise<Result<DeveloperBadge>>
  rank(): Promise<Result<RankRowView[]>>
  ruleBreaks(page: { start: number; span: number }): Promise<Result<Page<RuleBreakView>>>
  /** 只在有红点时发出清除请求。 */
  readCredit(): Promise<Result<null>>
}

export function createDeveloperPage(ctx: WebappContext): DeveloperPageService {
  return {
    overview: () => loadOverview(ctx),
    async badge() {
      if ((await ctx.gate.demo()) === null) return ok({ visible: false, creditUnread: false })
      return ctx.gate.read(async ({ developer: d }) => {
        const [setting, notice] = await Promise.all([d.levelSetting(), d.creditNotice()])
        return ok({
          visible: isOk(setting) && setting.value.showPage,
          creditUnread: isOk(notice) && notice.value.unread
        })
      })
    },
    rank: () =>
      ctx.gate.read(async ({ developer: d }) => {
        const page = await d.contributionRank()
        if (!isOk(page)) return page
        return ok(page.value.items.map((r) => ({ ...r, avatarUrl: safeImageUrl(r.avatarUrl) })))
      }),
    ruleBreaks: (page) =>
      ctx.gate.read(async ({ developer: d }) => {
        const result = await d.ruleBreaks(page)
        if (!isOk(result)) return result
        return ok({ items: result.value.items.map(toRuleBreakView), total: result.value.total })
      }),
    readCredit: () =>
      ctx.gate.write('readSportRemove', async ({ developer: d }) => {
        const notice = await d.creditNotice()
        if (!isOk(notice)) return notice
        return notice.value.unread ? d.markCreditViewed(notice.value.version) : ok(null)
      })
  }
}
