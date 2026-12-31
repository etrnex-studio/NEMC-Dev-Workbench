import { describe, expect, it } from 'vitest'
import { richEmpty, richLength } from './rich-length'

describe('富文本字数', () => {
  it('与 Quill 一致：段落字符加图片，段间计 1，实体按一个字符', () => {
    expect(richLength('')).toBe(0)
    expect(richLength('<p><br></p>')).toBe(0)
    expect(richLength('<p>ab</p><p><img src="x"></p>')).toBe(4)
    expect(richLength('<p><strong>a&lt;b</strong></p>')).toBe(3)
  })

  it('只有空行时为空', () => {
    expect(richEmpty('<p><br></p><p> </p>')).toBe(true)
    expect(richEmpty('<p><img src="x"></p>')).toBe(false)
  })
})
