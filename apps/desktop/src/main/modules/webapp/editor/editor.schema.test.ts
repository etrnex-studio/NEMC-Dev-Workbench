import { describe, expect, it } from 'vitest'
import { projectPackageSchema, saveSchema } from './editor.schema'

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

describe('editor:save 的 bodyType 参数', () => {
  const form = (bodyType: unknown) => ({
    itemId: null,
    checkApply: true,
    form: {
      variant: 'new',
      name: '皮肤',
      domainServer: false,
      removeDomainReason: '',
      collection: null,
      officialItem: null,
      original: true,
      proof: null,
      joint: null,
      tags: null,
      prerequisiteId: null,
      activityDesc: '',
      syncPc: false,
      priceType: 'free',
      price: 0,
      priceRank: -4,
      channelPrice: null,
      discounts: [],
      info: '<p>x</p>',
      guides: [],
      updateSummary: '',
      weakOffline: null,
      priType: 4,
      subType: 41,
      modSecondType: null,
      effects: null,
      labels: [],
      rarity: null,
      playPlan: null,
      ea: null,
      mountCall: null,
      modVersion: null,
      bodyType,
      lobby: null,
      resources: [],
      channels: {},
      banner: null,
      video: null
    }
  })

  it('接受非空字符串、整数（含 0）与 null，拒绝空字符串与小数', () => {
    expect(saveSchema.safeParse(form('slim')).success).toBe(true)
    expect(saveSchema.safeParse(form(0)).success).toBe(true)
    expect(saveSchema.safeParse(form(2)).success).toBe(true)
    expect(saveSchema.safeParse(form(null)).success).toBe(true)
    expect(saveSchema.safeParse(form('')).success).toBe(false)
    expect(saveSchema.safeParse(form(1.5)).success).toBe(false)
  })
})
