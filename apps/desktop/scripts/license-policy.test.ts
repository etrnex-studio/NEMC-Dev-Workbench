import { describe, expect, it } from 'vitest'
import { isLicenseAllowed } from './license-policy'

describe('isLicenseAllowed', () => {
  it.each(['MIT', 'ISC', '(MIT OR Apache-2.0)', 'MIT AND BSD-3-Clause', '(MIT OR GPL-3.0)'])(
    '允许 %s',
    (expr) => {
      expect(isLicenseAllowed(expr)).toBe(true)
    }
  )

  it.each(['GPL-3.0', 'AGPL-3.0', 'MIT AND GPL-3.0', 'UNKNOWN', 'SEE LICENSE IN LICENSE', ''])(
    '拒绝 %s',
    (expr) => {
      expect(isLicenseAllowed(expr)).toBe(false)
    }
  )
})
