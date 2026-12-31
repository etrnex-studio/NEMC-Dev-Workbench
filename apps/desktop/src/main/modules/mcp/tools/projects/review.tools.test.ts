import { describe, expect, it } from 'vitest'
import type { ReviewFinding, ReviewResult } from '../../../../../shared/dto/review'
import { fakeCall, runTool } from '../__fixtures__/fake-call'
import { projectReview } from './review.tools'

const finding = (severity: ReviewFinding['severity'], rule: string): ReviewFinding => ({
  rule,
  stage: 'python',
  severity,
  code: 18,
  file: 'behavior_pack/scripts/a.py',
  projectFile: 'behavior_pack/scripts/a.py',
  line: 3,
  column: null,
  params: rule === 'not-whitelisted' ? { module: 'os' } : {},
  gap: null
})

const PROJECT_ULID = '01ARZ3NDEKTSV4RRFFQ69G5FAV'

const result: ReviewResult = {
  projectId: PROJECT_ULID,
  finishedAt: Date.UTC(2026, 10, 27, 12),
  durationMs: 1000,
  recognized: { behavior: 1, resource: 1, world: false },
  files: 5,
  bytes: 2048,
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
    files: 3
  },
  findings: [finding('warning', 'not-whitelisted'), finding('error', 'syntax')],
  firstFailing: 'python'
}

describe('project_review', () => {
  it('描述中标明 pylint 1.9.3 与 astroid 1.6.5 校准版本', () => {
    expect(projectReview.description).toContain('1.9.3')
    expect(projectReview.description).toContain('1.6.5')
    expect(projectReview.description).not.toContain('1.9.5')
  })

  it('错误在前，省略空字段，按条数截断并给出省略数，并透出校准字段', async () => {
    const { call } = fakeCall({ 'review:start': result })
    expect(
      await runTool('project_review', { projectId: PROJECT_ULID, limit: 1 }, call)
    ).toMatchObject({
      kind: 'ok',
      value: {
        python: {
          pylintVersion: '1.9.5',
          astroidVersion: '1.6.6',
          expectedPylintVersion: '1.9.3',
          expectedAstroidVersion: '1.6.5',
          versionMismatch: true
        },
        counts: { error: 1, warning: 1 },
        firstFailing: 'python',
        findings: [{ severity: 'error', rule: 'syntax', code: 18, line: 3 }],
        omitted: 1
      }
    })
  })

  it('按等级筛选并透出校准字段；上次结果没有时为 null', async () => {
    const { call } = fakeCall({ 'review:state': { running: null, last: result } })
    const out = await runTool(
      'project_review_result',
      { projectId: PROJECT_ULID, severity: 'warning' },
      call
    )
    expect(out).toMatchObject({
      kind: 'ok',
      value: {
        last: {
          python: {
            astroidVersion: '1.6.6',
            expectedPylintVersion: '1.9.3',
            expectedAstroidVersion: '1.6.5',
            versionMismatch: true
          },
          findings: [{ rule: 'not-whitelisted', params: { module: 'os' } }]
        }
      }
    })
    const none = fakeCall({ 'review:state': { running: null, last: null } })
    expect(
      await runTool('project_review_result', { projectId: PROJECT_ULID }, none.call)
    ).toMatchObject({
      kind: 'ok',
      value: { running: null, last: null }
    })
  })
})
