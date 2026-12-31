import { describe, expect, it } from 'vitest'
import { resultSchema } from './review.schema'

const PROJECT_ULID = '01ARZ3NDEKTSV4RRFFQ69G5FAV'

const baseResult = {
  projectId: PROJECT_ULID,
  finishedAt: Date.UTC(2026, 10, 27, 12),
  durationMs: 1200,
  recognized: { behavior: 1, resource: 1, world: false },
  files: 5,
  bytes: 2048,
  findings: [],
  firstFailing: null
}

describe('review.schema', () => {
  it('兼容不含校准字段的历史 last.json', () => {
    const legacy = {
      ...baseResult,
      python: {
        state: 'ran',
        reason: null,
        pythonVersion: '2.7.18',
        pylintVersion: '1.9.5',
        sdkVersion: '3.10.0.81573',
        files: 2
      }
    }
    const parsed = resultSchema.safeParse(legacy)
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    expect(parsed.data.python).toEqual(legacy.python)
  })

  it('支持带 astroid 与版本校准字段的 last.json', () => {
    const current = {
      ...baseResult,
      python: {
        state: 'ran',
        reason: null,
        pythonVersion: '2.7.18',
        pylintVersion: '1.9.5',
        astroidVersion: '1.6.6',
        expectedPylintVersion: '1.9.3',
        expectedAstroidVersion: '1.6.5',
        versionMismatch: true,
        sdkVersion: '3.10.0.81573',
        files: 2
      }
    }
    const parsed = resultSchema.safeParse(current)
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    expect(parsed.data.python).toEqual(current.python)
  })
})
