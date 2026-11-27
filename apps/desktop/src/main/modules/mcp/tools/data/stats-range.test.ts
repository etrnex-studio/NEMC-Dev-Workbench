import { describe, expect, it } from 'vitest'
import { RANGE_RULES } from '../../../../../shared/analytics-rules'
import { localMonthsAgo, monthsBetween, resolveMonths, resolveRange } from './stats-range'

const now = new Date(2026, 10, 26, 15, 30)
const message = (r: { kind: string; message?: string }) => (r.kind === 'ok' ? '' : r.message)

describe('resolveRange', () => {
  it('不填时为截至昨天的默认天数，晚于昨天的结束日期按昨天', () => {
    expect(resolveRange({}, RANGE_RULES.track, { defaultDays: 7, now })).toEqual({
      kind: 'ok',
      value: { from: '2026-11-19', to: '2026-11-25' }
    })
    expect(
      resolveRange({ from: '2026-11-01', to: '2026-11-30' }, RANGE_RULES.track, {
        defaultDays: 7,
        now
      })
    ).toMatchObject({ value: { from: '2026-11-01', to: '2026-11-25' } })
  })

  it('订单可以查到今天', () => {
    expect(
      resolveRange({}, { maxDays: 180 }, { defaultDays: 31, includeToday: true, now })
    ).toEqual({ kind: 'ok', value: { from: '2026-10-27', to: '2026-11-26' } })
  })

  it('超出规则时说明原因与今天的日期', () => {
    const tooLong = resolveRange({ from: '2026-10-01' }, RANGE_RULES.summary, {
      defaultDays: 7,
      now
    })
    expect(message(tooLong)).toContain('最多 30 天')
    expect(message(tooLong)).toContain('今天是 2026-11-26')
    const window = resolveRange({ from: '2026-11-10' }, RANGE_RULES.performance, {
      defaultDays: 7,
      now
    })
    expect(message(window)).toContain('2026-11-18 到 2026-11-25')
    expect(message(resolveRange({ from: '2026-11-26' }, {}, { defaultDays: 1, now }))).toContain(
      '次日才有'
    )
    expect(
      message(
        resolveRange({ from: '2021-08-01', to: '2021-08-10' }, RANGE_RULES.summary, {
          defaultDays: 1,
          now
        })
      )
    ).toContain('2021-09-01')
  })
})

describe('resolveMonths', () => {
  it('不填为本月；月份展开到首尾两天', () => {
    expect(resolveMonths({}, RANGE_RULES.months, now)).toEqual({
      kind: 'ok',
      value: { from: '2026-11-01', to: '2026-11-30' }
    })
    expect(resolveMonths({ from: '2025-11', to: '2026-02' }, RANGE_RULES.months, now)).toEqual({
      kind: 'ok',
      value: { from: '2025-11-01', to: '2026-02-28' }
    })
  })

  it('最多相隔 12 个月，开始不能晚于结束', () => {
    expect(resolveMonths({ from: '2025-11', to: '2026-11' }, RANGE_RULES.months, now).kind).toBe(
      'ok'
    )
    expect(
      message(resolveMonths({ from: '2025-10', to: '2026-11' }, RANGE_RULES.months, now))
    ).toContain('12 个月')
    expect(
      resolveMonths({ from: '2026-11', to: '2026-10' }, RANGE_RULES.months, now).kind
    ).not.toBe('ok')
  })
})

describe('日期换算', () => {
  it('整月数舍去不足一个月的部分；参照日为上个月的同一天', () => {
    expect(monthsBetween({ from: '2025-11-26', to: '2026-11-25' })).toBe(11)
    expect(monthsBetween({ from: '2025-11-01', to: '2026-11-01' })).toBe(12)
    expect(localMonthsAgo(1, now)).toBe('2026-10-26')
  })
})
