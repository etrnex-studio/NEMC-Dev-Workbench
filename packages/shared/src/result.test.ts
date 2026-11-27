import { describe, expect, it } from 'vitest'
import { fail, mapOk, ok } from './result'

describe('mapOk', () => {
  it('maps the value of a success and passes failures through', () => {
    expect(mapOk(ok(2), (n) => n * 3)).toEqual(ok(6))
    const failure = fail('invalid', 'bad', { code: 'x' })
    expect(mapOk(failure, (n: number) => n * 3)).toBe(failure)
  })
})
