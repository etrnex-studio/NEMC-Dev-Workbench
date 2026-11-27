import { describe, expect, it } from 'vitest'
import { parseJsonc } from './jsonc'

describe('parseJsonc', () => {
  it('解析普通 JSON', () => {
    expect(parseJsonc('{"a": [1, 2], "b": null}')).toEqual({ a: [1, 2], b: null })
  })

  it('忽略行注释与块注释', () => {
    const text = `{
      // 行注释
      "a": 1, /* 块注释 */ "b": /* 内联 */ 2
    }`
    expect(parseJsonc(text)).toEqual({ a: 1, b: 2 })
  })

  it('字符串中的注释符号与转义引号保持原样', () => {
    const text = '{"url": "https://x.test/a//b", "c": "/* x */", "q": "say \\"hi\\" // no"}'
    expect(parseJsonc(text)).toEqual({
      url: 'https://x.test/a//b',
      c: '/* x */',
      q: 'say "hi" // no'
    })
  })

  it('允许对象与数组的尾随逗号，包括逗号后跟注释', () => {
    expect(parseJsonc('{"a": [1, 2,], "b": {"c": 1,},}')).toEqual({ a: [1, 2], b: { c: 1 } })
    expect(parseJsonc('[1, // 末项\n]')).toEqual([1])
  })

  it('字符串中的 ",}" 不当作尾随逗号', () => {
    expect(parseJsonc('{"a": ",}"}')).toEqual({ a: ',}' })
  })

  it('去掉开头的 BOM', () => {
    expect(parseJsonc('﻿{"a": 1}')).toEqual({ a: 1 })
  })

  it('语法错误或块注释未闭合时返回 null', () => {
    expect(parseJsonc('{"a": }')).toBeNull()
    expect(parseJsonc('{"a": 1} /* 未闭合')).toBeNull()
    expect(parseJsonc('')).toBeNull()
  })
})
