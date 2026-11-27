import type { DeveloperClassStep, OwnLevel } from '@workbench/nemc-api'
import { describe, expect, it } from 'vitest'
import { levelProgress, levelScale, levelTitle } from './developer.level'

const CEILINGS = [
  [100, 300, 600, 1000],
  [1500, 2200, 3000, 4000],
  [5500, 7000, 9000, 12_000],
  [16_000, 21_000, 27_000, 35_000],
  [45_000, 60_000, 80_000, 105_000, 140_000, 180_000, 230_000, 290_000, 360_000, 450_000, 560_000]
]
const STEPS: DeveloperClassStep[] = CEILINGS.flatMap((ceilings, c) =>
  ceilings.map((exp, l) => ({
    classNo: c + 1,
    level: l + 1,
    className: `第${c + 1}阶`,
    expCeiling: exp
  }))
)

const own = (patch: Partial<OwnLevel>): OwnLevel => ({
  nickname: '本人',
  classNo: 3,
  level: 2,
  totalExp: 6400,
  expFloor: 5500,
  expCeiling: 7000,
  nextClassName: '第4阶',
  upgradeAchieved: false,
  upgradeConditionHtml: '',
  contribution: { tier: 2, rank: 7, score: 86 },
  netgame: { tier: -1, rank: 0, score: 0, shown: false },
  contributionMonth: '2026-10',
  creditScore: 10,
  ...patch
})

const labels = (cells: ReturnType<typeof levelScale>) =>
  cells.map((c) => (c.kind === 'level' ? `LV.${c.level}` : c.kind))

describe('经验刻度', () => {
  it('第 1–4 阶：上一阶第 4 级作为第 0 级，最后一格为即将升阶', () => {
    const cells = levelScale(own({}), STEPS)
    expect(labels(cells)).toEqual(['LV.1', 'LV.2', 'LV.3', 'LV.4', 'upgrade'])
    expect(cells.map((c) => c.exp)).toEqual([4000, 5500, 7000, 9000, 12_000])
    expect(cells.map((c) => c.reached)).toEqual([true, true, false, false, false])
  })

  it('第 1 阶前面插入经验 0', () => {
    const cells = levelScale(own({ classNo: 1, level: 1, totalExp: 50 }), STEPS)
    expect(cells[0]).toEqual({ kind: 'level', level: 1, exp: 0, reached: true })
  })

  it('第 5 阶不满 5 级取前 5 格，满 5 级取第 5–11 格并以 MAX 结尾', () => {
    expect(labels(levelScale(own({ classNo: 5, level: 3 }), STEPS))).toEqual([
      'LV.1',
      'LV.2',
      'LV.3',
      'LV.4',
      'LV.5'
    ])
    const upper = levelScale(own({ classNo: 5, level: 6 }), STEPS)
    expect(labels(upper)).toEqual(['LV.5', 'LV.6', 'LV.7', 'LV.8', 'LV.9', 'LV.10', 'max'])
    expect(upper[0]?.exp).toBe(105_000)
  })
})

describe('进度', () => {
  it('按经验上下限计算，超过 100 视为已满', () => {
    expect(levelProgress(own({}))).toEqual({ percent: 60, full: false })
    expect(levelProgress(own({ totalExp: 7000 }))).toEqual({ percent: 100, full: false })
    expect(levelProgress(own({ totalExp: 9000 }))).toEqual({ percent: 100, full: true })
    expect(levelProgress(own({ totalExp: 100 })).percent).toBe(0)
  })

  it('第 5 阶以常量为界', () => {
    const low = levelProgress(own({ classNo: 5, level: 2, totalExp: 60_000, expFloor: 45_000 }))
    expect(low.percent).toBeGreaterThan(0)
    expect(low.percent).toBeLessThan(0.001)
    const high = own({ classNo: 5, level: 6, totalExp: 11_101_020_000, expCeiling: 11_101_030_000 })
    expect(levelProgress(high).percent).toBeCloseTo(50)
  })

  it('标签副标题取该阶第一项的名称', () => {
    expect(levelTitle(own({}), STEPS)).toBe('第3阶lv.2')
    expect(levelTitle(own({ classNo: 9 }), STEPS)).toBe('')
  })
})
