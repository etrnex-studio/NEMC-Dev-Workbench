import { describe, expect, it } from 'vitest'
import {
  formatDate,
  formatDateTimeMin,
  formatDateTimeSec,
  formatMonthDay,
  pad2,
  startOfDay
} from './date-format'

// 用本地时间构造，结果与运行环境的时区无关
const AT = new Date(2026, 0, 5, 7, 8, 9).getTime()

describe('date-format', () => {
  it('补零到两位', () => {
    expect(pad2(3)).toBe('03')
    expect(pad2(12)).toBe('12')
  })

  it('日期支持毫秒、Date 与不同分隔符', () => {
    expect(formatDate(AT)).toBe('2026-01-05')
    expect(formatDate(new Date(AT))).toBe('2026-01-05')
    expect(formatDate(AT, '.')).toBe('2026.01.05')
    expect(formatDate(AT, '')).toBe('20260105')
  })

  it('月日', () => {
    expect(formatMonthDay(AT)).toBe('01-05')
    expect(formatMonthDay(new Date(AT), '.')).toBe('01.05')
  })

  it('日期时间分为到分钟与到秒两种', () => {
    expect(formatDateTimeMin(AT)).toBe('2026-01-05 07:08')
    expect(formatDateTimeSec(AT)).toBe('2026-01-05 07:08:09')
    expect(formatDateTimeSec(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31 23:59:59')
  })

  it('空值显示为 -', () => {
    expect(formatDate(null)).toBe('-')
    expect(formatDateTimeMin(null)).toBe('-')
    expect(formatDateTimeSec(null)).toBe('-')
  })

  it('当天 0 点', () => {
    expect(startOfDay(AT)).toBe(new Date(2026, 0, 5).getTime())
    expect(startOfDay(new Date(2026, 0, 5).getTime())).toBe(new Date(2026, 0, 5).getTime())
  })
})
