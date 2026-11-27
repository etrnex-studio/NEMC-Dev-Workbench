import { describe, expect, it } from 'vitest'
import { fitFontSize } from './placeholder-media'

describe('占位素材的标题字号', () => {
  it('从起始字号逐步缩小到放得下为止', () => {
    // 每个字宽等于字号，10 个字
    const measure = (size: number) => size * 10
    expect(fitFontSize(measure, { start: 80, min: 10, maxWidth: 500 })).toBe(50)
  })

  it('放得下时保持起始字号；再小也放不下时停在最小字号', () => {
    expect(fitFontSize(() => 10, { start: 32.6, min: 10, maxWidth: 100 })).toBe(32)
    expect(fitFontSize(() => 1000, { start: 40, min: 12, maxWidth: 100 })).toBe(12)
  })
})
