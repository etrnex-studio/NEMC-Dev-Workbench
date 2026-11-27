import { describe, expect, it } from 'vitest'
import { classify, matcherOf, pieces, rangesIn, visibleLines } from './log-filter'

const line = (seq: number, text: string) => ({ seq, text, at: 0 })

describe('日志过滤', () => {
  it('Traceback 的后续行与它同属错误，跨批次也能续接', () => {
    const first = classify(
      [line(1, '[INFO][Developer] ok'), line(2, 'Traceback (most recent call last):')],
      null
    )
    const second = classify(
      [line(3, '  File "main.py", line 3, in <module>'), line(4, '[INFO] next')],
      first.at(-1)?.level ?? null
    )
    expect([...first, ...second].map((l) => l.level)).toEqual(['info', 'error', 'error', 'info'])
  })

  it('普通文本会转义，正则写错时报告', () => {
    const plain = matcherOf({ text: 'a.b', regex: false, caseSensitive: false })
    expect(plain instanceof RegExp && rangesIn('A.B axb', plain)).toEqual([[0, 3]])
    expect(matcherOf({ text: '(', regex: true, caseSensitive: true })).toBe('invalid')
    expect(matcherOf({ text: '', regex: true, caseSensitive: true })).toBeNull()
  })

  it('切分命中段，并按错误与命中过滤', () => {
    expect(pieces('get_cls success', [[8, 15]])).toEqual([
      { text: 'get_cls ', hit: false },
      { text: 'success', hit: true }
    ])
    const lines = classify([line(1, '[ERROR] boom'), line(2, '[INFO] boom'), line(3, 'x')], null)
    const m = matcherOf({ text: 'boom', regex: false, caseSensitive: true })
    const matcher = m === 'invalid' ? null : m
    expect(visibleLines(lines, matcher, { errorsOnly: true, onlyMatches: false })).toHaveLength(1)
    expect(visibleLines(lines, matcher, { errorsOnly: false, onlyMatches: true })).toHaveLength(2)
  })
})
