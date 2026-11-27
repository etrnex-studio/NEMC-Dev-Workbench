import { describe, expect, it } from 'vitest'
import { heightFrames } from './use-height-tween'

describe('高度过渡', () => {
  it('变化很小时不过渡；过渡期间裁剪溢出', () => {
    expect(heightFrames(100, 101)).toBeNull()
    expect(heightFrames(56, 180)).toEqual([
      { height: '56px', overflow: 'clip' },
      { height: '180px', overflow: 'clip' }
    ])
  })
})
