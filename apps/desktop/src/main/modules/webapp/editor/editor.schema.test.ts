import { describe, expect, it } from 'vitest'
import { projectPackageSchema } from './editor.schema'

describe('editor:upload-project-package 的参数', () => {
  const base = {
    projectId: '01M89JB7RXJYMBSCB6JK7614VK',
    priType: 2,
    subType: 21,
    lobbySync: false
  }

  it('接受数字组件 ID 或 null（新建组件）', () => {
    expect(projectPackageSchema.safeParse({ ...base, componentId: '100000000101' }).success).toBe(
      true
    )
    expect(projectPackageSchema.safeParse({ ...base, componentId: null }).success).toBe(true)
  })

  it('拒绝不是数字的组件 ID 与不是项目 ID 的值', () => {
    expect(projectPackageSchema.safeParse({ ...base, componentId: 'ddd' }).success).toBe(false)
    expect(
      projectPackageSchema.safeParse({ ...base, projectId: '../x', componentId: null }).success
    ).toBe(false)
  })
})
