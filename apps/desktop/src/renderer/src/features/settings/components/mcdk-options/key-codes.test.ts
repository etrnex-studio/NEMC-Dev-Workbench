import { describe, expect, it } from 'vitest'
import { codeOf, nameOf } from './key-codes'

describe('快捷键键码', () => {
  it('按 KeyboardEvent.code 换算成 Windows 虚拟键码', () => {
    expect(codeOf('KeyR')).toBe(82)
    expect(codeOf('Digit0')).toBe(48)
    expect(codeOf('Numpad5')).toBe(101)
    expect(codeOf('F5')).toBe(116)
    expect(codeOf('F13')).toBeNull()
    expect(codeOf('Backquote')).toBe(192)
    expect(codeOf('ShiftLeft')).toBeNull()
  })

  it('键码显示为按键名', () => {
    expect(nameOf(82)).toBe('R')
    expect(nameOf(116)).toBe('F5')
    expect(nameOf(101)).toBe('Num 5')
    expect(nameOf(192)).toBe('`')
    expect(nameOf(250)).toBe('#250')
  })
})
