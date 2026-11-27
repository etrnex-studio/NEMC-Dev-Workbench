import { describe, expect, it } from 'vitest'
import { pathSegments, requiresApproval } from './review-guard'

const BASE = 'https://api.example.test/'
const segmentsOf = (path: string) => pathSegments(new URL(path, BASE))

describe('requiresApproval', () => {
  it.each([
    ['PUT', 'items/categories/pe/1/apply_review'],
    ['PUT', 'items/categories/pe/1/cancel_review/'],
    ['PUT', 'items/categories/pe/1/self-test-apply'],
    ['PUT', 'items/categories/pe/1/online'],
    ['PUT', 'items/categories/pe/1/appoint_online'],
    ['PUT', 'items/categories/pe/1/remind?x=1'],
    ['PUT', 'items/categories/pe/1/urgent-admin#/update'],
    ['PUT', 'items/categories/pe/1/apply_review/x/..'],
    ['PUT', 'items/categories/pe/1/urgent/x/%2e%2E'],
    ['POST', 'items/apply-exempt-perf-review'],
    ['DELETE', 'items/categories/pe/1']
  ] as const)('%s %s 需要审批', (method, path) => {
    expect(requiresApproval(method, segmentsOf(path) ?? [])).toBe(true)
  })

  it.each([
    ['GET', 'items/categories/pe/1/apply_review'],
    ['POST', 'items/categories/pe/upload'],
    ['POST', 'items/categories/pe/1/update']
  ] as const)('%s %s 不需要审批', (method, path) => {
    expect(requiresApproval(method, segmentsOf(path) ?? [])).toBe(false)
  })
})

describe('pathSegments', () => {
  it('按最终地址取解码后的路径段：去掉查询串、片段与 .. 段', () => {
    expect(segmentsOf('items/a%20b/1?x=/y#/z')).toEqual(['items', 'a b', '1'])
    expect(segmentsOf('items/x/../1/online')).toEqual(['items', '1', 'online'])
  })

  it('段内含编码的斜杠或反斜杠、无法解码时为 null', () => {
    expect(segmentsOf('items/categories/pe/1%2Furgent')).toBeNull()
    expect(segmentsOf('items/categories/pe/1%5curgent')).toBeNull()
    expect(segmentsOf('items/%E0%A4%A')).toBeNull()
  })
})
