import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fail, ok } from '@workbench/shared'
import type { EditorConsts, EditorUser } from '@workbench/nemc-api'
import type { EditorContextView, EditorItemView } from '../../../../shared/dto/editor'
import type { McpPermission } from '../../../../shared/dto/mcp'
import type { Logger } from '../../../infra/logger'
import { createApprovals } from '../mcp.approval'
import { createToolHost } from '../mcp.host'
import { fakeCall, runTool } from './__fixtures__/fake-call'
import { descriptorOf, MCP_TOOLS, type McpTool } from './index'

const VALID_ULID = '01ARZ3NDEKTSV4RRFFQ69G5FAV'
const VALID_ULID_2 = '01ARZ3NDEKTSV4RRFFQ69G5FAW'
const UUID_1 = '00000000-0000-4000-8000-000000000001'
const UUID_2 = '00000000-0000-4000-8000-000000000002'
const UUID_3 = '00000000-0000-4000-8000-000000000003'
const silent: Logger = { debug() {}, info() {}, warn() {}, error() {} }

const tempDirs: string[] = []

function makeTempDir(prefix = 'nemc-mcp-contracts-'): string {
  const dir = mkdtempSync(path.join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
})

function makePngBytes(width: number, height: number, extraSize = 0): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  const out = new Uint8Array(24 + extraSize)
  out.set(sig, 0)
  const view = new DataView(out.buffer)
  view.setUint32(8, 13)
  out.set([0x49, 0x48, 0x44, 0x52], 12)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return out
}

function makeJpegBytes(): Uint8Array {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
}

function mp4Box(type: string, ...parts: Uint8Array[]): Uint8Array {
  const size = 8 + parts.reduce((n, p) => n + p.length, 0)
  const out = new Uint8Array(size)
  new DataView(out.buffer).setUint32(0, size)
  out.set(new TextEncoder().encode(type), 4)
  let at = 8
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

function makeMp4Bytes(width: number, height: number, seconds: number, codec = 'avc1'): Uint8Array {
  const mvhd = new Uint8Array(20)
  new DataView(mvhd.buffer).setUint32(12, 1000)
  new DataView(mvhd.buffer).setUint32(16, seconds * 1000)
  const hdlr = new Uint8Array(12)
  hdlr.set(new TextEncoder().encode('vide'), 8)
  const stsd = new Uint8Array(8 + 36)
  stsd.set(new TextEncoder().encode(codec), 12)
  new DataView(stsd.buffer).setUint16(8 + 32, width)
  new DataView(stsd.buffer).setUint16(8 + 34, height)
  const trak = mp4Box(
    'trak',
    mp4Box('mdia', mp4Box('hdlr', hdlr), mp4Box('minf', mp4Box('stbl', mp4Box('stsd', stsd))))
  )
  return Uint8Array.from([
    ...mp4Box('ftyp', new TextEncoder().encode('isom'), new Uint8Array(4)),
    ...mp4Box('moov', mp4Box('mvhd', mvhd), trak)
  ])
}

function createHostHarness(
  toolNames: readonly string[],
  call: (channel: string, request: unknown) => Promise<unknown>,
  permissions: Record<string, McpPermission> = {}
) {
  const tools = toolNames.map((name) => {
    const found = MCP_TOOLS.find((t) => t.name === name)
    if (!found) throw new Error(`Missing tool: ${name}`)
    return found
  })
  const changed = vi.fn()
  const record = vi.fn()
  const approvals = createApprovals({ changed, focus: () => {}, timeoutMs: 2000, limit: 4 })
  const host = createToolHost({
    tools,
    permission: (t) => permissions[t.name] ?? 'ask',
    approvals,
    identity: async () => ({ platformKey: 'a'.repeat(64), name: '测试账号' }),
    ctx: { call: call as never },
    record,
    logger: silent
  })
  return { host, approvals, changed, record }
}

function makeEditorContext(overrides: Partial<EditorContextView> = {}): EditorContextView {
  const user: EditorUser = {
    canSyncPc: true,
    official: false,
    isOfficial: false,
    cardBound: true,
    realnamePending: false,
    prerequisiteSwitch: true,
    skinForbidden: false,
    eaEnabled: false,
    eaCooldownDays: 0,
    eaCooldownUntil: null,
    tagLimited: false,
    canSetOfficialItem: false,
    canOfficeChannel: false,
    usePriceRank: true,
    canSetConflictNotify: false,
    canSetDlc: false,
    unlimitReviewLimit: false,
    canSetAiCommands: true,
    individual: false
  }
  const consts: EditorConsts = {
    priTypes: [
      { id: 1, title: '地图' },
      { id: 2, title: 'AddOn' },
      { id: 6, title: '联机大厅' }
    ],
    subTypes: {
      '2': [
        {
          id: 10,
          title: '玩法模组',
          vipOnly: false,
          modVersion: true,
          video: true,
          isEffect: false,
          fpType: 'zip_package',
          fileType: 'zip',
          fileTypes: ['zip'],
          eqSize: [],
          ltSize: null,
          gtSize: null,
          bodyTypes: [],
          lobby: false
        },
        {
          id: 11,
          title: '限定槽位模组',
          vipOnly: false,
          modVersion: true,
          video: true,
          isEffect: false,
          fpType: 'zip_package',
          fileType: 'zip',
          fileTypes: ['zip'],
          eqSize: [],
          ltSize: null,
          gtSize: null,
          bodyTypes: [],
          lobby: false
        }
      ],
      '6': [
        {
          id: 60,
          title: '大厅地图',
          vipOnly: false,
          modVersion: false,
          video: true,
          isEffect: false,
          fpType: 'zip_package',
          fileType: 'zip',
          fileTypes: ['zip'],
          eqSize: [],
          ltSize: null,
          gtSize: null,
          bodyTypes: [],
          lobby: true
        }
      ]
    },
    modSecondTypes: [{ id: 101, title: '基础玩法' }],
    realmsOnlyTypes: [],
    playLabels: [{ id: 101, title: '冒险' }],
    themeLabels: [{ id: 201, title: '奇幻' }],
    channels: [
      {
        id: 5,
        title: '组件图标',
        width: 960,
        height: 960,
        required: true,
        version: 1,
        notEnabled: false
      },
      {
        id: 7,
        title: '会员角标',
        width: 128,
        height: 128,
        required: false,
        version: 1,
        notEnabled: false
      },
      {
        id: 1001,
        title: '轮播图1',
        width: 960,
        height: 540,
        required: true,
        version: 1,
        notEnabled: false
      },
      {
        id: 1002,
        title: '轮播图2',
        width: 960,
        height: 540,
        required: false,
        version: 1,
        notEnabled: false
      },
      {
        id: 1003,
        title: '轮播图3',
        width: 960,
        height: 540,
        required: false,
        version: 1,
        notEnabled: false
      },
      {
        id: 99,
        title: '迭代ICON',
        width: 960,
        height: 960,
        required: false,
        version: 1,
        notEnabled: true
      }
    ],
    specialChannels: {
      '11': [5, 1001]
    },
    priceTypes: [
      { id: 'free', title: '免费' },
      { id: 'diamond', title: '钻石' },
      { id: 'nosale', title: '非卖品' }
    ],
    rarities: [],
    modVersions: ['1.22'],
    priEffects: [],
    subEffects: {},
    chargeTypes: ['worlds'],
    lobbyTags: [{ id: 1, title: '生存' }],
    itemTagLimit: 2
  }
  return {
    demo: true,
    user,
    consts,
    texts: { queueTooLong: '' },
    priceRankSwitch: true,
    priceRanks: [
      { price: 100, canDiscount: true, minDiscount: 50 },
      { price: 300, canDiscount: true, minDiscount: 50 }
    ],
    emeraldOpen: false,
    collectionSwitch: false,
    modApiOptions: [{ version: '1.22', label: '1.22' }],
    modVersion: {
      defaultVersion: '1.22',
      releaseVersion: '1.22',
      releaseAt: null,
      notification: ''
    },
    tagLibrary: ['冒险', '生存'],
    joint: [],
    achievementPermission: true,
    ...overrides
  }
}

function makeEditorItem(overrides: Partial<EditorItemView> = {}): EditorItemView {
  return {
    itemId: '123456',
    version: '1.0.0',
    normalNumber: 'N001',
    vanityNumber: 'V001',
    status: 'init',
    onlineTime: null,
    discountActivityStatus: '',
    playPlanExpireAt: null,
    demoId: '',
    vipOnly: false,
    mainCity: false,
    lobbySync: false,
    name: '测试组件',
    domainServer: false,
    collectionId: 0,
    collectionName: '',
    officialItem: false,
    original: true,
    proof: { present: false, url: '' },
    jointActivity: false,
    jointName: '',
    jointTags: [],
    tags: ['冒险'],
    prerequisite: null,
    activityDesc: '',
    syncPc: false,
    priceType: 'free',
    price: 0,
    priceRank: -4,
    channelPrice: 0,
    channelPriceRank: -4,
    discounts: [],
    info: '<p>原组件详情内容</p>',
    guides: [{ id: 'g1', status: 'online', title: '玩法攻略' }],
    updateSummary: '初始版本',
    weakOffline: false,
    weakOfflineReason: '',
    priType: 2,
    subType: 10,
    modSecondType: 101,
    priEffect: null,
    subEffect: null,
    labels: [101, 201],
    rarity: null,
    playPlan: false,
    playPlanMonths: null,
    ea: false,
    mountCall: false,
    modVersion: '1.22',
    bodyType: null,
    lobby: {
      antiCheat: true,
      commercial: false,
      achievement: true,
      achievementConfig: { id: 'ach1', name: 'ach.zip', addVersion: false },
      achievementBackground: { present: true, url: 'https://x.163.com/ach.png' },
      minNum: 1,
      maxNum: 4,
      forceMaxNum: 8,
      tags: [1],
      competitive: false
    },
    resources: [{ id: 'pkg1', name: 'addon.zip', addVersion: false }],
    channels: [
      { id: 5, media: { present: true, url: 'https://x.163.com/5.png' } },
      { id: 1001, media: { present: true, url: 'https://x.163.com/1001.png' } }
    ],
    banner: { present: true, url: 'https://x.163.com/banner.png' },
    video: { present: true, url: 'https://x.163.com/v.mp4' },
    cover: { present: true, url: 'https://x.163.com/cover.png' },
    ...overrides
  } as EditorItemView
}

describe('非编辑器 MCP 工具 JSON Schema 契约', () => {
  const OPEN_MAP_EXEMPTIONS = new Set([
    'testing_mcdk_call.properties.args',
    'testing_screenshot.properties.args',
    'testing_mcdk_input.properties.args'
  ])

  function findEmptyAdditionalProperties(node: unknown, currentPath: string, hits: string[]): void {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      node.forEach((item, i) => findEmptyAdditionalProperties(item, `${currentPath}[${i}]`, hits))
      return
    }
    const rec = node as Record<string, unknown>
    const ap = rec['additionalProperties']
    if (
      ap &&
      typeof ap === 'object' &&
      !Array.isArray(ap) &&
      Object.keys(ap as Record<string, unknown>).length === 0 &&
      !OPEN_MAP_EXEMPTIONS.has(currentPath)
    ) {
      hits.push(currentPath)
    }
    for (const [k, v] of Object.entries(rec)) {
      findEmptyAdditionalProperties(v, currentPath ? `${currentPath}.${k}` : k, hits)
    }
  }

  it('全部非编辑器工具不得导出空壳 additionalProperties: {}（显式白名单的 MCDK args 除外）', () => {
    const nonEditorTools: readonly McpTool[] = MCP_TOOLS.filter(
      (t) => t.group !== 'studio_ui' && t.group !== 'studio_anim'
    )
    const emptyHits: string[] = []
    for (const tool of nonEditorTools) {
      const schema = descriptorOf(tool).inputSchema
      findEmptyAdditionalProperties(schema, tool.name, emptyHits)
    }
    expect(emptyHits).toEqual([])
  })

  it('platform_editor_save.form 完整导出 EditorFormInput 字段、严格嵌套边界与中文说明', () => {
    const tool = MCP_TOOLS.find((t) => t.name === 'platform_editor_save')!
    const schema = descriptorOf(tool).inputSchema as {
      properties: {
        form: {
          additionalProperties: boolean
          description: string
          properties: Record<string, { description?: string }>
        }
      }
    }
    const formSchema = schema.properties.form
    expect(formSchema.additionalProperties).toBe(false)

    const expectedFields = [
      'variant',
      'name',
      'domainServer',
      'removeDomainReason',
      'collection',
      'officialItem',
      'original',
      'proof',
      'joint',
      'tags',
      'prerequisiteId',
      'activityDesc',
      'syncPc',
      'priceType',
      'price',
      'priceRank',
      'channelPrice',
      'discounts',
      'info',
      'guides',
      'updateSummary',
      'weakOffline',
      'priType',
      'subType',
      'modSecondType',
      'effects',
      'labels',
      'rarity',
      'playPlan',
      'ea',
      'mountCall',
      'modVersion',
      'bodyType',
      'lobby',
      'resources',
      'channels',
      'banner',
      'video'
    ]
    for (const field of expectedFields) {
      expect(formSchema.properties[field], `missing ${field}`).toBeDefined()
      expect(
        formSchema.properties[field]?.description?.length ?? 0,
        `missing description on ${field}`
      ).toBeGreaterThan(2)
    }
    expect(formSchema.properties['resources']?.description).toContain('uploadId')
    expect(formSchema.properties['channels']?.description).toContain('"5"')
    expect(formSchema.properties['channels']?.description).toContain('video.cover')
  })
})

describe('跨分组 Schema 对齐与校验前移', () => {
  it('project_* 与 testing_* 的 projectId 拒绝短 ID 并接受 26 位 ULID', () => {
    const idTools = MCP_TOOLS.filter((t) => {
      const schema = descriptorOf(t).inputSchema as { properties?: Record<string, unknown> }
      return (
        (t.group === 'projects' ||
          t.group === 'testing' ||
          t.name === 'platform_upload_project_package') &&
        Boolean(schema.properties?.['projectId'])
      )
    })
    expect(idTools.length).toBeGreaterThanOrEqual(20)
    for (const tool of idTools) {
      const bad = tool.schema.safeParse({ projectId: 'p1' })
      expect(bad.success, `${tool.name} should reject 'p1'`).toBe(false)
    }
    const detailTool = MCP_TOOLS.find((t) => t.name === 'project_detail')!
    expect(detailTool.schema.safeParse({ projectId: VALID_ULID }).success).toBe(true)

    const depTool = MCP_TOOLS.find((t) => t.name === 'project_add_dependency')!
    expect(
      depTool.schema.safeParse({ projectId: VALID_ULID, dependencyProjectId: 'dep' }).success
    ).toBe(false)
    expect(
      depTool.schema.safeParse({ projectId: VALID_ULID, dependencyProjectId: VALID_ULID_2 }).success
    ).toBe(true)
  })

  it('严格边界 .strict() 拒绝未知字段（packs / world / conflict / mcdk_options_update / editor_save）', () => {
    const updatePacks = MCP_TOOLS.find((t) => t.name === 'project_update_packs')!
    expect(
      updatePacks.schema.safeParse({
        projectId: VALID_ULID,
        packs: [{ path: 'bp', typoField: 1 }]
      }).success
    ).toBe(false)

    const createProj = MCP_TOOLS.find((t) => t.name === 'project_create')!
    expect(
      createProj.schema.safeParse({
        name: 'demo',
        type: 'map',
        namespace: 'demo_ns',
        world: { gameType: 1, difficulty: 1, generator: 1, extraKey: true }
      }).success
    ).toBe(false)

    const applyReview = MCP_TOOLS.find((t) => t.name === 'platform_apply_review')!
    expect(
      applyReview.schema.safeParse({
        itemId: '123',
        conflict: { mode: 1, scopes: [1], badKey: 1 }
      }).success
    ).toBe(false)

    const mcdkUpdate = MCP_TOOLS.find((t) => t.name === 'mcdk_options_update')!
    expect(
      mcdkUpdate.schema.safeParse({ hotReload: { mods: true, unknownFlag: true } }).success
    ).toBe(false)
    expect(
      mcdkUpdate.schema.safeParse({ debuggers: { modpc: { enabled: true, extra: 1 } } }).success
    ).toBe(false)

    const editorSave = MCP_TOOLS.find((t) => t.name === 'platform_editor_save')!
    expect(
      editorSave.schema.safeParse({ itemId: null, form: { nonexistentField: 1 } }).success
    ).toBe(false)
  })

  it('experiments<=64、suffix<=16、testing_launch.name trim、seed safe int、mcdk args、personas.status 边界生效', () => {
    const worldUpdate = MCP_TOOLS.find((t) => t.name === 'project_world_update')!
    const exp65 = Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`exp_${i}`, true]))
    const exp64 = Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`exp_${i}`, true]))
    expect(
      worldUpdate.schema.safeParse({ projectId: VALID_ULID, experiments: exp65 }).success
    ).toBe(false)
    expect(
      worldUpdate.schema.safeParse({ projectId: VALID_ULID, experiments: exp64 }).success
    ).toBe(true)

    const copyTool = MCP_TOOLS.find((t) => t.name === 'testing_copy')!
    expect(
      copyTool.schema.safeParse({ saveId: 's0123456789', suffix: 'a'.repeat(17) }).success
    ).toBe(false)
    expect(
      copyTool.schema.safeParse({ saveId: 's0123456789', suffix: 'a'.repeat(16) }).success
    ).toBe(true)

    const launchTool = MCP_TOOLS.find((t) => t.name === 'testing_launch')!
    expect(launchTool.schema.safeParse({ projectId: VALID_ULID, name: '   ' }).success).toBe(false)
    const trimmed = launchTool.schema.parse({ projectId: VALID_ULID, name: '  测试世界  ' })
    expect(trimmed['name']).toBe('测试世界')

    const saveTool = MCP_TOOLS.find((t) => t.name === 'testing_save')!
    expect(
      saveTool.schema.safeParse({ projectId: VALID_ULID, seed: Number.MAX_SAFE_INTEGER + 1 })
        .success
    ).toBe(false)
    expect(saveTool.schema.safeParse({ projectId: VALID_ULID, seed: 12345 }).success).toBe(true)

    for (const name of ['testing_mcdk_call', 'testing_screenshot', 'testing_mcdk_input']) {
      const tool = MCP_TOOLS.find((t) => t.name === name)!
      const base =
        name === 'testing_mcdk_call'
          ? { saveId: 's0123456789', tool: 'get_game_state' }
          : { saveId: 's0123456789' }
      const tooMany = Object.fromEntries(Array.from({ length: 33 }, (_, i) => [`k_${i}`, i]))
      expect(tool.schema.safeParse({ ...base, args: tooMany }).success, name).toBe(false)
      expect(tool.schema.safeParse({ ...base, args: { ['x'.repeat(65)]: 1 } }).success, name).toBe(
        false
      )
      expect(tool.schema.safeParse({ ...base, args: { key: 'val' } }).success, name).toBe(true)
    }

    const personas = MCP_TOOLS.find((t) => t.name === 'platform_personas')!
    for (const valid of ['', 'online', 'accept', 'reviewing', 'init']) {
      expect(personas.schema.safeParse({ status: valid }).success).toBe(true)
    }
    expect(personas.schema.safeParse({ status: 'bad_status' }).success).toBe(false)
  })

  it('platform_discounts、platform_review_activities 半套参数与 discount_join / set_cover 均在弹窗前拦截', async () => {
    const callSpy = vi.fn(async () => ok([]))
    const { host, approvals, record } = createHostHarness(
      [
        'platform_discounts',
        'platform_review_activities',
        'platform_discount_join',
        'project_set_cover'
      ],
      callSpy,
      {
        platform_discounts: 'allow',
        platform_review_activities: 'allow',
        platform_discount_join: 'ask',
        project_set_cover: 'ask'
      }
    )

    const d1 = await host.call({
      name: 'platform_discounts',
      args: { activityId: 'act1' },
      client: null
    })
    const d2 = await host.call({
      name: 'platform_discounts',
      args: { moduleId: 'mod1' },
      client: null
    })
    const r1 = await host.call({
      name: 'platform_review_activities',
      args: { moduleId: 'mod1' },
      client: null
    })
    expect(d1).toMatchObject({ isError: true })
    expect(d2).toMatchObject({ isError: true })
    expect(r1).toMatchObject({ isError: true })

    const joinBad1 = await host.call({
      name: 'platform_discount_join',
      args: { action: 'join', activityId: 'act1', itemIds: ['123'], discount: 80 },
      client: null
    })
    const joinBad2 = await host.call({
      name: 'platform_discount_join',
      args: { action: 'join', activityId: 'act1', moduleId: 'm1', itemIds: ['123'] },
      client: null
    })
    const coverBad1 = await host.call({
      name: 'project_set_cover',
      args: { projectId: VALID_ULID, source: 'gradient' },
      client: null
    })
    const coverBad2 = await host.call({
      name: 'project_set_cover',
      args: { projectId: VALID_ULID, source: 'platform' },
      client: null
    })

    for (const res of [joinBad1, joinBad2, coverBad1, coverBad2]) {
      expect(res).toMatchObject({ isError: true })
    }
    expect(approvals.pending()).toHaveLength(0)
    expect(callSpy).not.toHaveBeenCalled()
    expect(record).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'invalid' }))

    const joinTool = MCP_TOOLS.find((t) => t.name === 'platform_discount_join')!
    expect(
      joinTool.schema.safeParse({
        action: 'join',
        activityId: 'act1',
        moduleId: 'm1',
        itemIds: ['123'],
        discount: 80,
        partitionId: 'bad space!'
      }).success
    ).toBe(false)
  })
})

describe('platform 编辑闭环与只读工具', () => {
  it('platform_editor_context 与 platform_guide_read 正确调用只读通道', async () => {
    const ctxView = makeEditorContext()
    const { call, calls } = fakeCall({
      'editor:context': ctxView,
      'editor:guide': { title: '新手攻略', html: '<p>内容</p>' }
    })

    const ctxRes = await runTool('platform_editor_context', {}, call)
    expect(ctxRes).toEqual(ok(ctxView))

    const guideRes = await runTool('platform_guide_read', { itemId: '123456', guideId: 'g1' }, call)
    expect(guideRes).toEqual(ok({ title: '新手攻略', html: '<p>内容</p>' }))
    expect(calls).toEqual([
      ['editor:context', null],
      ['editor:guide', { itemId: '123456', guideId: 'g1' }]
    ])
  })

  it('platform_editor_item 清晰分离 13 个 readonly 键、editableForm 与 mediaPresent', async () => {
    const ctxView = makeEditorContext()
    const itemView = makeEditorItem()
    const { call } = fakeCall({ 'editor:context': ctxView, 'editor:item': itemView })

    const res = await runTool('platform_editor_item', { itemId: '123456' }, call)
    expect(res.kind).toBe('ok')
    if (res.kind !== 'ok') return
    const data = res.value as {
      itemId: string
      readonly: Record<string, unknown>
      editableForm: Record<string, unknown>
      mediaPresent: Record<string, unknown>
    }
    expect(Object.keys(data.readonly).sort()).toEqual([
      'demoId',
      'discountActivityStatus',
      'guides',
      'itemId',
      'lobbySync',
      'mainCity',
      'normalNumber',
      'onlineTime',
      'playPlanExpireAt',
      'status',
      'vanityNumber',
      'version',
      'vipOnly'
    ])
    expect(data.editableForm['info']).toBe('<p>原组件详情内容</p>')
    expect(data.editableForm['tags']).toEqual(['冒险'])
    expect(data.mediaPresent).toMatchObject({
      banner: true,
      video: true,
      cover: true,
      achievementBackground: true,
      channels: [5, 1001]
    })

    const saveTool = MCP_TOOLS.find((t) => t.name === 'platform_editor_save')!
    expect(
      saveTool.schema.safeParse({ itemId: '123456', form: data.editableForm, checkApply: true })
        .success
    ).toBe(true)
  })

  it('platform_editor_save 更新态支持局部合并（不误清 sibling、info: null 保留原文），并在弹窗前校验与生成人类可读摘要', async () => {
    const ctxView = makeEditorContext()
    const itemView = makeEditorItem({ priType: 6, subType: 60 })
    const savedCalls: unknown[] = []
    const callFn = vi.fn(async (channel: string, request: unknown) => {
      if (channel === 'editor:context') return ok(ctxView)
      if (channel === 'editor:item') return ok(itemView)
      if (channel === 'editor:preflight-save') return ok(null)
      if (channel === 'editor:save') {
        savedCalls.push(request)
        return ok({ itemId: '123456', needCheckApply: true, queueLength: 0 })
      }
      return fail('internal', `unexpected ${channel}`)
    })

    const { host, approvals } = createHostHarness(['platform_editor_save'], callFn)

    const invalidBeforePopup = await host.call({
      name: 'platform_editor_save',
      args: { itemId: '123456', form: { priceType: 'diamond', priceRank: -1 } },
      client: null
    })
    expect(invalidBeforePopup).toMatchObject({ isError: true })

    const outOfBoundsRank = await host.call({
      name: 'platform_editor_save',
      args: { itemId: '123456', form: { priceType: 'diamond', priceRank: 99 } },
      client: null
    })
    expect(outOfBoundsRank).toMatchObject({ isError: true })
    expect(JSON.stringify(outOfBoundsRank)).toContain('priceRank')

    expect(approvals.pending()).toHaveLength(0)
    expect(savedCalls).toHaveLength(0)

    const pending = host.call({
      name: 'platform_editor_save',
      args: {
        itemId: '123456',
        form: {
          name: '更新后的名字',
          channels: { '1002': { kind: 'upload', uploadId: UUID_1 } },
          video: { cover: { kind: 'upload', uploadId: UUID_2 } },
          lobby: { achievement: { background: { kind: 'upload', uploadId: UUID_3 } } }
        }
      },
      client: { name: 'codex', version: '1' }
    })

    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    const view = approvals.pending()[0]!
    const argMap = Object.fromEntries(view.args.map((a) => [a.key, a.value]))
    expect(argMap['saveMode']).toContain('123456')
    expect(argMap['name']).toBe('更新后的名字')
    expect(argMap['infoSummary']).toBe('保留原详情')
    expect(argMap['mediaSummary']).toContain('新传成就底图')
    expect(argMap['patchFields']).toContain('channels')

    approvals.answer(view.id, true)
    const okRes = await pending
    expect(okRes).not.toMatchObject({ isError: true })
    expect(savedCalls).toHaveLength(1)
    expect(savedCalls[0]).toMatchObject({
      itemId: '123456',
      form: {
        name: '更新后的名字',
        info: null,
        channels: {
          '5': { kind: 'keep' },
          '1001': { kind: 'keep' },
          '1002': { kind: 'upload', uploadId: UUID_1 }
        },
        video: {
          video: { kind: 'keep' },
          cover: { kind: 'upload', uploadId: UUID_2 }
        },
        lobby: {
          antiCheat: true,
          achievement: {
            config: { kind: 'keep', id: 'ach1', addVersion: false },
            background: { kind: 'upload', uploadId: UUID_3 }
          }
        }
      }
    })
  })

  it('platform_editor_save 新建态自动补全默认值并拦截缺漏核心字段与失效 uploadId', async () => {
    const ctxView = makeEditorContext()
    const callFn = vi.fn(async (channel: string, request: unknown) => {
      if (channel === 'editor:context') return ok(ctxView)
      if (channel === 'editor:preflight-save') {
        const req = request as { form: { banner?: { uploadId?: string } | null } }
        if (req.form.banner?.uploadId === UUID_3) {
          return fail('invalid', '上传凭证已失效', { code: 'upload_expired' })
        }
        return ok(null)
      }
      if (channel === 'editor:save') {
        return ok({ itemId: '999001', needCheckApply: true, queueLength: 1 })
      }
      return fail('internal', `unexpected ${channel}`)
    })

    const { host, approvals } = createHostHarness(['platform_editor_save'], callFn)

    const incomplete = await host.call({
      name: 'platform_editor_save',
      args: { itemId: null, form: { name: '半成品', priType: 2, subType: 10 } },
      client: null
    })
    expect(incomplete).toMatchObject({ isError: true })
    expect(JSON.stringify(incomplete)).toContain('组件表单校验未通过')
    expect(approvals.pending()).toHaveLength(0)

    const disallowedSlot = await host.call({
      name: 'platform_editor_save',
      args: {
        itemId: null,
        form: {
          name: '非法槽位',
          original: true,
          priType: 2,
          subType: 11,
          channels: { '1002': { kind: 'upload', uploadId: UUID_2 } }
        }
      },
      client: null
    })
    expect(disallowedSlot).toMatchObject({ isError: true })
    expect(JSON.stringify(disallowedSlot)).toContain('media_slot_disallowed')
    expect(approvals.pending()).toHaveLength(0)

    const prereqCreate = host.call({
      name: 'platform_editor_save',
      args: {
        itemId: null,
        form: {
          name: '新建前置模组',
          priType: 9,
          info: '<p>前置详情</p>',
          resources: [{ kind: 'upload', uploadId: UUID_1, addVersion: false }],
          channels: {
            '5': { kind: 'upload', uploadId: UUID_2 },
            '1001': { kind: 'upload', uploadId: UUID_2 }
          }
        }
      },
      client: null
    })
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    const prereqView = approvals.pending()[0]!
    expect(prereqView.args.find((a) => a.key === 'pricing')?.value).toContain('免费')
    approvals.answer(prereqView.id, true)
    expect(await prereqCreate).not.toMatchObject({ isError: true })

    const expiredUpload = await host.call({
      name: 'platform_editor_save',
      args: {
        itemId: null,
        form: {
          name: '新建组件',
          original: true,
          priType: 2,
          subType: 10,
          modSecondType: 101,
          labels: [101, 201],
          mountCall: false,
          priceType: 'free',
          info: '<p>新建详情</p>',
          resources: [{ kind: 'upload', uploadId: UUID_1, addVersion: false }],
          channels: {
            '5': { kind: 'upload', uploadId: UUID_2 },
            '1001': { kind: 'upload', uploadId: UUID_2 }
          },
          banner: { kind: 'upload', uploadId: UUID_3 }
        }
      },
      client: null
    })
    expect(expiredUpload).toMatchObject({ isError: true })
    expect(JSON.stringify(expiredUpload)).toContain('upload_expired')
    expect(approvals.pending()).toHaveLength(0)

    const validCreate = host.call({
      name: 'platform_editor_save',
      args: {
        itemId: null,
        form: {
          name: '新建组件',
          original: true,
          priType: 2,
          subType: 10,
          modSecondType: 101,
          labels: [101, 201],
          mountCall: false,
          priceType: 'diamond',
          priceRank: 1,
          info: '<p>新建详情</p>',
          resources: [{ kind: 'upload', uploadId: UUID_1, addVersion: false }],
          channels: {
            '5': { kind: 'upload', uploadId: UUID_2 },
            '1001': { kind: 'upload', uploadId: UUID_2 }
          },
          banner: { kind: 'upload', uploadId: UUID_2 }
        }
      },
      client: null
    })
    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    const view = approvals.pending()[0]!
    expect(view.args.find((a) => a.key === 'pricing')?.value).toContain('300')
    approvals.answer(view.id, true)
    const saved = await validCreate
    expect(JSON.stringify(saved)).toContain('999001')
  })
})

describe('platform_upload_media 安全校验、promoDir 与部分失败契约', () => {
  it('在确认弹窗前拒绝相对路径、UNC、符号链接/目录连接点、非普通文件、魔数不匹配、尺寸错误、超限、VIP 槽位与次类别冲突', async () => {
    const dir = makeTempDir()
    const realDir = path.join(dir, 'real')
    mkdirSync(realDir)

    const fakePngAsJpg = path.join(realDir, 'fake.png')
    writeFileSync(fakePngAsJpg, makeJpegBytes())

    const wrongDimPng = path.join(realDir, 'wrong-dim.png')
    writeFileSync(wrongDimPng, makePngBytes(200, 200))

    const oversizedAch = path.join(realDir, 'big-ach.png')
    writeFileSync(oversizedAch, makePngBytes(1000, 1625, 2 * 1024 * 1024 + 64))

    const validSlot5 = path.join(realDir, 'slot5.png')
    writeFileSync(validSlot5, makePngBytes(960, 960))

    const validSlot1002 = path.join(realDir, 'slot1002.png')
    writeFileSync(validSlot1002, makePngBytes(960, 540))

    const badCodecMp4 = path.join(realDir, 'bad-codec.mp4')
    writeFileSync(badCodecMp4, makeMp4Bytes(1920, 1080, 15, 'hvc1'))

    const junctionDir = path.join(dir, 'junction-dir')
    symlinkSync(realDir, junctionDir, 'junction')

    const ctxView = makeEditorContext()
    const callFn = vi.fn(async (channel: string) => {
      if (channel === 'editor:context') return ok(ctxView)
      return fail('internal', `unexpected ${channel}`)
    })
    const { host, approvals } = createHostHarness(['platform_upload_media'], callFn)

    const badCalls: unknown[] = [
      { items: [{ target: 'banner', filePath: 'relative/banner.png' }] },
      { items: [{ target: 'banner', filePath: '\\\\server\\share\\banner.png' }] },
      { items: [{ target: 'banner', filePath: 'C:\\tmp\\evil\tbanner.png' }] },
      { items: [{ target: 'banner', filePath: 'C:\\tmp\\a.txt:b.png' }] },
      { items: [{ target: 'channel', slotId: 99, filePath: validSlot5 }] },
      { items: [{ target: 'banner', filePath: path.join(realDir, '..', 'real', 'slot5.png') }] },
      { items: [{ target: 'channel', slotId: 5, filePath: path.join(junctionDir, 'slot5.png') }] },
      { items: [{ target: 'proof', filePath: realDir }] },
      { items: [{ target: 'proof', filePath: fakePngAsJpg }] },
      { items: [{ target: 'channel', slotId: 5, filePath: wrongDimPng }] },
      { items: [{ target: 'achievement_bg', filePath: oversizedAch }] },
      { items: [{ target: 'channel', slotId: 7, filePath: validSlot5 }] },
      { items: [{ target: 'channel', slotId: 1002, filePath: validSlot1002 }], subType: 11 },
      { items: [{ target: 'video', filePath: badCodecMp4 }] }
    ]

    for (const args of badCalls) {
      const res = await host.call({ name: 'platform_upload_media', args, client: null })
      expect(res, JSON.stringify(args)).toMatchObject({ isError: true })
    }

    const promoIncompleteDir = path.join(dir, 'promo-incomplete')
    mkdirSync(promoIncompleteDir)
    writeFileSync(path.join(promoIncompleteDir, 'cover.png'), makePngBytes(960, 960))
    const missingSlideRes = await host.call({
      name: 'platform_upload_media',
      args: { promoDir: promoIncompleteDir },
      client: null
    })
    expect(missingSlideRes).toMatchObject({ isError: true })
    expect(JSON.stringify(missingSlideRes)).toContain('slide-01.png')

    const promoBrokenLinkDir = path.join(dir, 'promo-broken')
    mkdirSync(promoBrokenLinkDir)
    writeFileSync(path.join(promoBrokenLinkDir, 'cover.png'), makePngBytes(960, 960))
    writeFileSync(path.join(promoBrokenLinkDir, 'slide-01.png'), makePngBytes(960, 540))
    symlinkSync(
      path.join(dir, 'missing-target'),
      path.join(promoBrokenLinkDir, 'slide-02.png'),
      'junction'
    )
    const brokenLinkRes = await host.call({
      name: 'platform_upload_media',
      args: { promoDir: promoBrokenLinkDir },
      client: null
    })
    expect(brokenLinkRes).toMatchObject({ isError: true })

    expect(approvals.pending()).toHaveLength(0)
    expect(callFn.mock.calls.every(([ch]) => ch === 'editor:context')).toBe(true)
  })

  it('promoDir 映射 4 张宣传图、展示透明审批清单，并在顺序上传后输出 editorFormPatch', async () => {
    const dir = makeTempDir()
    const cover = path.join(dir, 'cover.png')
    const s1 = path.join(dir, 'slide-01.png')
    const s2 = path.join(dir, 'slide-02.png')
    const s3 = path.join(dir, 'slide-03.png')
    writeFileSync(cover, makePngBytes(960, 960))
    writeFileSync(s1, makePngBytes(960, 540))
    writeFileSync(s2, makePngBytes(960, 540))
    writeFileSync(s3, makePngBytes(960, 540))

    const ctxView = makeEditorContext()
    let seq = 0
    const ids = [UUID_1, UUID_2, UUID_3, '00000000-0000-4000-8000-000000000004']
    const uploadCalls: unknown[] = []
    const callFn = vi.fn(async (channel: string, request: unknown) => {
      if (channel === 'editor:context') return ok(ctxView)
      if (channel === 'editor:upload-image') {
        uploadCalls.push(request)
        const id = ids[seq++]!
        return ok({ uploadId: id, fileName: 'img.png', size: 24, previewUrl: '' })
      }
      return fail('internal', `unexpected ${channel}`)
    })

    const { host, approvals } = createHostHarness(['platform_upload_media'], callFn)
    const pending = host.call({
      name: 'platform_upload_media',
      args: { promoDir: dir },
      client: { name: 'claude', version: '1' }
    })

    await vi.waitFor(() => expect(approvals.pending()).toHaveLength(1))
    const view = approvals.pending()[0]!
    const argMap = Object.fromEntries(view.args.map((a) => [a.key, a.value]))
    expect(argMap['uploadCount']).toBe('4 个文件')
    expect(argMap['uploadFiles']).toContain('[channel#5]')
    expect(argMap['uploadFiles']).toContain('960x960')
    expect(argMap['uploadFiles']).toContain('[channel#1001]')
    expect(argMap['uploadFiles']).toContain('960x540')
    expect(argMap['uploadFiles']).toContain(s3)

    approvals.answer(view.id, true)
    const res = await pending
    expect(uploadCalls).toHaveLength(4)
    const payload = JSON.parse((res?.content[0] as { text: string }).text) as {
      editorFormPatch: { channels: Record<string, { kind: string; uploadId: string }> }
    }
    expect(payload.editorFormPatch).toEqual({
      channels: {
        '5': { kind: 'upload', uploadId: UUID_1 },
        '1001': { kind: 'upload', uploadId: UUID_2 },
        '1002': { kind: 'upload', uploadId: UUID_3 },
        '1003': { kind: 'upload', uploadId: '00000000-0000-4000-8000-000000000004' }
      }
    })
  })

  it('批量上传中途失败时不自动重试，并返回已成功凭证、失败项与未尝试项', async () => {
    const dir = makeTempDir()
    const banner = path.join(dir, 'banner.png')
    const cover = path.join(dir, 'cover.png')
    const rich = path.join(dir, 'rich.png')
    writeFileSync(banner, makePngBytes(940, 450))
    writeFileSync(cover, makePngBytes(992, 558))
    writeFileSync(rich, makePngBytes(400, 300))

    let imgUploads = 0
    const callFn = vi.fn(async (channel: string) => {
      if (channel === 'editor:upload-image') {
        imgUploads += 1
        if (imgUploads === 1) {
          return ok({ uploadId: UUID_1, fileName: 'banner.png', size: 24, previewUrl: '' })
        }
        return fail('rejected', '平台配额限制', { code: 'rejected' })
      }
      return fail('internal', `unexpected ${channel}`)
    })

    const res = await runTool(
      'platform_upload_media',
      {
        items: [
          { target: 'banner', filePath: banner },
          { target: 'video_cover', filePath: cover },
          { target: 'rich', filePath: rich }
        ]
      },
      callFn as never
    )

    expect(imgUploads).toBe(2)
    expect(res.kind).toBe('rejected')
    if (res.kind !== 'rejected') return
    expect(res.code).toBe('media_upload_partial_failure')
    expect(res.message).toContain(UUID_1)
    expect(res.message).toContain(cover)
    expect(res.message).toContain('平台配额限制')
    expect(res.message).toContain(rich)
  })
})
