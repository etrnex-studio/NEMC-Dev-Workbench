import { describe, expect, it } from 'vitest'
import { matchPieces, MAX_MATCHES } from './find-text'

describe('matchPieces', () => {
  it('不区分大小写，匹配可以跨越行内元素拆开的文字段', () => {
    const pieces = ['调用 Get', 'Config', 'Item 返回配置；getconfigitem 也算']
    expect(matchPieces(pieces, 'getConfigItem')).toEqual([
      { start: { piece: 0, offset: 3 }, end: { piece: 2, offset: 4 } },
      { start: { piece: 2, offset: 10 }, end: { piece: 2, offset: 23 } }
    ])
  })

  it('空白查询没有结果；匹配不重叠且有上限', () => {
    expect(matchPieces(['abc'], '  ')).toEqual([])
    expect(matchPieces(['aaaa'], 'aa')).toHaveLength(2)
    expect(matchPieces(['x'.repeat(MAX_MATCHES + 5)], 'x')).toHaveLength(MAX_MATCHES)
  })
})
