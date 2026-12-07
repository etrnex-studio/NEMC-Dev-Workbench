import { isOk, type Result } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { createApprovalRegistry } from '../../approval/approval'
import { routeDemoRequest, type DemoRoute } from '../../demo/demo-router'
import { getMcConstants, getUserInfo, postCategory } from '../../endpoints/endpoints.gen'
import { PLATFORM_API_BASE } from '../../platform'
import { createTransport } from '../../transport/transport'
import {
  EDITOR_DEMO_CONSTS,
  EDITOR_DEMO_USER,
  editorDemoRoutes,
  editorDemoSettings
} from './editor.demo'
import { createEditorService } from './editor.service'
import type { EditorSaveInput } from './editor.types'

/** 只含编辑页数据的演示平台：账号开关、mc_consts 与运营配置由 editor.demo 提供。 */
function client() {
  const settings = editorDemoSettings()
  const base: DemoRoute[] = [
    { method: 'GET', path: getUserInfo.path(), handle: () => EDITOR_DEMO_USER },
    { method: 'GET', path: getMcConstants.path(), handle: () => EDITOR_DEMO_CONSTS },
    {
      method: 'GET',
      path: 'setting/common/',
      handle: ({ query }) => ({ setting: settings[query.get('name') ?? ''] ?? {} })
    }
  ]
  const routes = [...base, ...editorDemoRoutes()]
  const approvals = createApprovalRegistry()
  const transport = createTransport({
    baseUrl: PLATFORM_API_BASE,
    approvals,
    fetch: async (url, init) => {
      const reply = await routeDemoRequest(routes, new URL(url), init)
      return new Response(JSON.stringify(reply.body), { status: 200 })
    }
  })
  const issue = (itemId: string, action: string) =>
    approvals.issue({ channel: 'pe', itemId, action })
  return { editor: createEditorService(transport), issue }
}

function value<T>(result: Result<T>): T {
  if (!isOk(result)) throw new Error(`${result.kind}: ${result.message}`)
  return result.value
}

const input = (name: string): EditorSaveInput => ({
  variant: 'new',
  chargeType: 'worlds',
  permissions: { dlc: false, aiCommands: false },
  name,
  domainServer: false,
  removeDomainReason: '',
  collection: false,
  officialItem: null,
  original: true,
  proof: null,
  joint: null,
  tags: ['科技'],
  prerequisiteId: null,
  activityDesc: '',
  syncPc: false,
  priceType: 'free',
  price: 0,
  priceRank: -4,
  channelPrice: null,
  discounts: [],
  infoHtml: '<p>详情</p>',
  guides: [],
  updateSummary: '',
  weakOffline: null,
  priType: 2,
  subType: 21,
  modSecondType: 201,
  effects: null,
  labels: [101, 201],
  rarity: null,
  playPlan: false,
  ea: false,
  mountCall: false,
  lobby: null,
  modVersion: '1.22',
  bodyType: null,
  resources: [],
  channels: {},
  banner: null,
  video: null
})

describe('编辑页演示', () => {
  it('账号开关、mc_consts、运营配置与已有组件', async () => {
    const { editor } = client()
    expect(value(await editor.user())).toMatchObject({ canSyncPc: true, cardBound: true })
    expect(value(await editor.consts()).channels.length).toBeGreaterThan(3)
    expect(value(await editor.settings()).priceRanks.length).toBe(4)
    expect(value(await editor.detail('100000000101'))).toMatchObject({
      status: 'online',
      priceType: 'diamond',
      tags: ['科技', '自动化']
    })
    expect(value(await editor.tagLibrary())).toContain('科技')
    expect(value(await editor.searchCollections('工业'))).toEqual([
      { id: 1, title: '演示合集：工业时代' }
    ])
  })

  it('新建：首次保存提示排队，确认后创建并可回读', async () => {
    const { editor } = client()
    const first = value(await editor.save(null, input('新组件'), true))
    expect(first).toMatchObject({ needCheckApply: true, queueLength: 30 })
    const saved = value(await editor.save(null, input('新组件'), true))
    expect(saved.needCheckApply).toBe(false)
    expect(value(await editor.detail(saved.itemId))).toMatchObject({
      name: '新组件',
      status: 'init'
    })
  })

  it('成就开关不是整数时按真实平台返回参数错误；联机大厅经整理后可以保存', async () => {
    const routes = editorDemoRoutes()
    const url = new URL(postCategory.path('pe', undefined), PLATFORM_API_BASE)
    const body = JSON.stringify({ item_name: '大厅', achievement_enabled: false })
    const reply = await routeDemoRequest(routes, url, { method: 'POST', body })
    expect(reply.body).toMatchObject({
      status: 'params error',
      msg: expect.stringContaining('achievement_enabled：Not a valid integer')
    })
    const { editor } = client()
    const lobby = { ...input('联机大厅'), priType: 6, subType: 61, modSecondType: null }
    value(await editor.save(null, lobby, true))
    expect(value(await editor.save(null, lobby, true)).needCheckApply).toBe(false)
  })

  it('皮肤未选体型时按平台返回 params error，选择有效体型后可以保存并回读', async () => {
    const { editor } = client()
    const skin = { ...input('测试皮肤'), priType: 4, subType: 41, modSecondType: null }
    expect(await editor.save(null, skin, true)).toMatchObject({
      kind: 'rejected',
      message: expect.stringContaining('请选择正确的皮肤体型')
    })
    const valid = { ...skin, bodyType: 'slim' }
    value(await editor.save(null, valid, true))
    const saved = value(await editor.save(null, valid, true))
    expect(value(await editor.detail(saved.itemId)).bodyType).toBe('slim')
  })

  it('攻略即时增删；提审需要外部审批凭证，排队确认后重发', async () => {
    const { editor, issue } = client()
    const id = '100000000101'
    const created = value(
      await editor.saveGuide(id, { id: null, title: '进阶', contentHtml: '<p>x</p>' })
    )
    expect(value(await editor.guide(id, created.guideId)).title).toBe('进阶')
    value(await editor.removeGuide(id, created.guideId))
    const review = { text: '', conflict: null, checkApply: false }
    expect(await editor.applyReview(id, review)).toMatchObject({ kind: 'invalid' })
    expect(
      value(await editor.applyReview(id, review, issue(id, 'apply_review'))).needCheckApply
    ).toBe(true)
    const done = { ...review, checkApply: true }
    expect(
      value(await editor.applyReview(id, done, issue(id, 'apply_review'))).needCheckApply
    ).toBe(false)
    expect(value(await editor.detail(id)).status).toBe('reviewing')
  })
})
