import { describe, expect, it } from 'vitest'
import type {
  EditorContextView,
  EditorItemView,
  EditorUser,
  SubTypeConfig
} from '../../../../../../shared/dto/editor'
import {
  bodyTypeOptions,
  discountBounds,
  dropStaleImagePack,
  emptyForm,
  formPackageRule,
  imageSlots,
  lobbySubType,
  packageCategory,
  priceTypeOptions,
  priTypeOptions,
  roundPrice,
  switchPriceType,
  tagLength,
  toFormInput,
  validate,
  visibility,
  type EditorEnv,
  type EditorForm
} from '../../../../../../shared/editor'

const user = (patch: Partial<EditorUser> = {}): EditorUser =>
  ({
    canSyncPc: true,
    official: false,
    cardBound: true,
    realnamePending: false,
    prerequisiteSwitch: true,
    skinForbidden: false,
    eaEnabled: true,
    eaCooldownUntil: null,
    tagLimited: false,
    usePriceRank: false,
    canOfficeChannel: false,
    ...patch
  }) as EditorUser

const ctx = (patch: Partial<EditorContextView> = {}): EditorContextView =>
  ({
    demo: true,
    user: user(),
    consts: {
      priTypes: [1, 2, 3, 4, 7].map((id) => ({ id, title: `t${id}` })),
      subTypes: {
        '2': [
          {
            id: 21,
            title: '综合',
            fpType: null,
            video: null,
            modVersion: true,
            fileType: 'zip',
            fileTypes: ['zip'],
            eqSize: [],
            bodyTypes: []
          }
        ]
      },
      modSecondTypes: [],
      realmsOnlyTypes: [],
      playLabels: [],
      themeLabels: [],
      channels: [
        {
          id: 5,
          title: '图标',
          width: 256,
          height: 256,
          required: true,
          version: 1,
          notEnabled: false
        },
        {
          id: 7,
          title: '会员角标图',
          width: 200,
          height: 200,
          required: false,
          version: 1,
          notEnabled: false
        },
        {
          id: 1001,
          title: '轮播图1',
          width: 1280,
          height: 720,
          required: true,
          version: 1,
          notEnabled: false
        }
      ],
      specialChannels: { '41': [1001, 5] },
      priceTypes: [
        { id: 'diamond', title: '钻石' },
        { id: 'free', title: '免费' },
        { id: 'gift', title: '承接礼包' }
      ],
      modVersions: ['1.22']
    },
    texts: {},
    priceRankSwitch: true,
    priceRanks: [
      { price: 60, canDiscount: true, minDiscount: 50 },
      { price: 30, canDiscount: false, minDiscount: 100 }
    ],
    joint: [],
    collectionSwitch: false,
    modApiOptions: [],
    modVersion: {
      defaultVersion: '1.22',
      releaseVersion: '1.24',
      releaseAt: null,
      notification: ''
    },
    tagLibrary: [],
    ...patch
  }) as unknown as EditorContextView

const env = (patch: Partial<EditorEnv> = {}): EditorEnv => ({
  ctx: ctx(),
  item: null,
  variant: 'new',
  now: 0,
  ...patch
})

const filled = (e: EditorEnv, patch: Partial<EditorForm> = {}): EditorForm => ({
  ...emptyForm(e),
  name: '演示',
  original: true,
  priceType: 'free',
  info: '<p>详情</p>',
  priType: 2,
  subType: 21,
  modSecondType: 201,
  labels: [101, 201],
  mountCall: false,
  pack: { ref: { kind: 'upload', uploadId: 'u' }, name: 'a.zip', addVersion: true },
  channels: {
    '5': { ref: { kind: 'keep' }, url: '', name: '' },
    '1001': { ref: { kind: 'keep' }, url: '', name: '' }
  },
  ...patch
})

const keys = (e: EditorEnv, f: EditorForm) => validate(f, e, visibility(f, e)).map((i) => i.key)

describe('校验', () => {
  it('完整的 AddOn 没有问题', () => {
    const e = env()
    expect(keys(e, filled(e))).toEqual([])
  })

  it('推荐标签：至少一个玩法与一个主题，最多 3 个；第一方模组可免', () => {
    const e = env()
    expect(keys(e, filled(e, { labels: [201] }))).toEqual(['editor.rules.labelsPlay'])
    expect(keys(e, filled(e, { labels: [101, 102] }))).toEqual(['editor.rules.labelsTheme'])
    expect(keys(e, filled(e, { labels: [101, 102, 201, 202] }))).toEqual(['editor.rules.labelsMax'])
    expect(keys(e, filled(e, { labels: [], officialItem: true }))).toEqual([])
  })

  it('视频与封面成对；必传槽位；先行版不要求资源包', () => {
    const e = env()
    const video = { ref: { kind: 'upload' as const, uploadId: 'v' }, url: '', name: 'v.mp4' }
    expect(keys(e, filled(e, { video }))).toEqual(['editor.rules.needCover'])
    expect(keys(e, filled(e, { channels: {} }))).toEqual(['editor.rules.images'])
    expect(keys(e, filled(e, { pack: null }))).toEqual(['editor.rules.pack'])
    expect(keys(e, filled(e, { pack: null, ea: true }))).toEqual([])
  })

  it('旧版新建时必须选择是否原创，且没有推荐标签', () => {
    const e = env({ variant: 'legacy' })
    expect(keys(e, filled(e, { original: null, labels: [] }))).toEqual(['editor.rules.original'])
  })

  it('标签长度按字符数加汉字数', () => {
    expect(tagLength('科技abc')).toBe(7)
  })

  it('档位模式下钻石 priceRank 越界或为负时校验失败', () => {
    const e = env()
    expect(keys(e, filled(e, { priceType: 'diamond', priceRank: -1 }))).toEqual([
      'editor.rules.priceRank'
    ])
    expect(keys(e, filled(e, { priceType: 'diamond', priceRank: 99 }))).toEqual([
      'editor.rules.priceRank'
    ])
    expect(keys(e, filled(e, { priceType: 'diamond', priceRank: 1 }))).toEqual([])
  })
})

describe('选项与定价', () => {
  it('主类别去掉个性化，新版新建追加前置模组；“我的山头”只留 1/2/3', () => {
    const e = env()
    const form = filled(e)
    expect(priTypeOptions(form, e, '前置模组').map((o) => o.value)).toEqual([1, 2, 3, 4, 9])
    form.domainServer = true
    expect(priTypeOptions(form, e, '前置模组').map((o) => o.value)).toEqual([1, 2, 3])
  })

  it('槽位：专属列表按顺序，去掉会员角标图', () => {
    const e = env()
    expect(imageSlots(filled(e), e).map((s) => s.id)).toEqual([5, 1001])
    expect(imageSlots(filled(e, { subType: 41 }), e).map((s) => s.id)).toEqual([1001, 5])
  })

  it('未绑卡禁用钻石；承接礼包滤掉；实名审核中新建只能免费', () => {
    const labels = { unrestricted: '自定义钻石', point: '绿宝石' }
    const noCard = env({ ctx: ctx({ user: user({ cardBound: false }) }) })
    expect(priceTypeOptions(filled(noCard), noCard, labels)).toEqual([
      { value: 'diamond', label: '钻石', disabled: true },
      { value: 'free', label: '免费', disabled: false }
    ])
    const pending = env({ ctx: ctx({ user: user({ realnamePending: true }) }) })
    const disabled = priceTypeOptions(filled(pending), pending, labels).map((o) => o.disabled)
    expect(disabled).toEqual([true, false])
  })

  it('切换类型重置档位与折扣；价格取整；档位决定折扣下限', () => {
    const e = env()
    const form = filled(e, { discounts: [{ discount: 80 } as EditorForm['discounts'][number]] })
    switchPriceType(form, 'diamond')
    expect(form).toMatchObject({ priceRank: -100, price: 10, discounts: [] })
    expect(roundPrice(64, 'diamond')).toBe(60)
    expect(roundPrice(0, 'diamond')).toBe(10)
    expect(discountBounds({ ...form, priceRank: 0 }, e)).toEqual({ allowed: true, min: 50 })
    expect(discountBounds({ ...form, priceRank: 1 }, e).allowed).toBe(false)
  })
})

describe('保存请求', () => {
  it('编辑时未改动的标签与详情不提交；隐藏字段为 null', () => {
    const item = {
      itemId: '1',
      tags: ['科技'],
      info: '<p>详情</p>',
      domainServer: false,
      status: 'init',
      onlineTime: null,
      prerequisite: null,
      demoId: ''
    } as unknown as EditorItemView
    const e = env({ item })
    const form = filled(e, { tags: ['科技'] })
    const input = toFormInput(form, e, visibility(form, e))
    expect(input).toMatchObject({ tags: null, info: null, collection: null, weakOffline: null })
    expect(input.resources).toEqual([{ kind: 'upload', uploadId: 'u', addVersion: true }])
    expect(Object.keys(input.channels)).toEqual(['5', '1001'])
  })
})

describe('资源包槽位', () => {
  const sub = (id: number, patch: Partial<SubTypeConfig> = {}) =>
    ({
      id,
      title: `t${id}`,
      fpType: null,
      fileType: 'zip',
      fileTypes: ['zip'],
      eqSize: [],
      ltSize: null,
      gtSize: null,
      bodyTypes: [],
      ...patch
    }) as SubTypeConfig
  const withSubTypes = (
    subTypes: Record<string, SubTypeConfig[]>,
    patch: Partial<EditorEnv> = {}
  ) => env({ ctx: ctx({ consts: { ...ctx().consts, subTypes } }), ...patch })
  const SUB_TYPES = {
    '1': [
      sub(11, { fileType: 'zip|McWorld', fileTypes: ['zip', 'mcworld'] }),
      sub(12, { fileType: 'mcworld', fileTypes: ['mcworld'], video: false })
    ],
    '4': [
      sub(41, {
        fileType: 'png',
        fileTypes: ['png'],
        eqSize: [{ width: 64, height: 64 }],
        bodyTypes: [
          { id: 'normal', title: '标准（4像素手臂）' },
          { id: 0, title: '纤细（3像素手臂）' }
        ]
      }),
      sub(43, { fileType: 'png', fileTypes: ['png'] })
    ],
    '5': [sub(51, { fpType: false })],
    '6': [sub(62, { vipOnly: true }), sub(61)]
  }
  const upload = (name: string) => ({
    ref: { kind: 'upload' as const, uploadId: 'u' },
    name,
    addVersion: true
  })
  const issuesOf = (e: EditorEnv, f: EditorForm) => validate(f, e, visibility(f, e))

  it('联机大厅找不到次类别时改查地图的次类别；显示原文的格式列表', () => {
    const e = withSubTypes(SUB_TYPES)
    const form = filled(e, { priType: 6, subType: 12, pack: upload('a.mcworld') })
    expect(visibility(form, e).video).toBe(false)
    expect(formPackageRule(form, e)).toMatchObject({ extensions: ['mcworld'], formats: 'mcworld' })
    expect(formPackageRule(filled(e, { priType: 1, subType: 11 }), e).formats).toBe('zip、McWorld')
  })

  it('fp_type 显式为假值时不显示资源包，也不要求上传', () => {
    const e = withSubTypes(SUB_TYPES)
    const form = filled(e, { priType: 5, subType: 51, pack: null, modSecondType: null, labels: [] })
    expect(visibility(form, e).pack).toBe(false)
    expect(issuesOf(e, form).map((i) => i.key)).not.toContain('editor.rules.pack')
  })

  it('新上传的资源包格式不在当前列表里时提示应上传的格式', () => {
    const e = withSubTypes(SUB_TYPES)
    const form = filled(e, { priType: 1, subType: 12, pack: upload('a.zip') })
    expect(issuesOf(e, form)).toEqual([
      expect.objectContaining({
        key: 'editor.rules.packType',
        params: { list: 'mcworld' },
        toast: true
      })
    ])
    expect(issuesOf(e, { ...form, pack: upload('a.MCWORLD') })).toEqual([])
  })

  it('原有的资源包只在改了类别后检查；已同步联机大厅只收 zip', () => {
    const item = {
      priType: 1,
      subType: 11,
      lobbySync: false,
      status: 'init',
      onlineTime: null
    } as unknown as EditorItemView
    const e = withSubTypes(SUB_TYPES, { item })
    const kept = { ref: { kind: 'keep' as const, id: 'r1' }, name: 'a.mcworld', addVersion: true }
    expect(issuesOf(e, filled(e, { priType: 1, subType: 11, pack: kept }))).toEqual([])
    expect(
      issuesOf(e, filled(e, { priType: 1, subType: 12, pack: { ...kept, name: 'a.zip' } })).map(
        (i) => i.key
      )
    ).toEqual(['editor.rules.packType'])
    const synced = withSubTypes(SUB_TYPES, { item: { ...item, lobbySync: true } })
    // 编辑已同步的组件时，表单的 is_sync 取自详情（formFromItem）
    const lobby = { ...emptyForm(synced).lobby, sync: true }
    const form = filled(synced, { priType: 1, subType: 11, pack: upload('b.mcworld'), lobby })
    const packType = issuesOf(synced, form).find((i) => i.key === 'editor.rules.packType')
    expect(packType?.params).toEqual({ list: 'zip' })
    expect(packageCategory(form, synced).lobbySync).toBe(true)
  })

  it('换类别后宽高限制变了，新上传的图片包清空；zip 与原有文件不受影响', () => {
    const e = withSubTypes(SUB_TYPES)
    const form = filled(e, { priType: 4, subType: 41, pack: upload('skin.png') })
    const before = formPackageRule(form, e)
    form.subType = 43
    dropStaleImagePack(form, e, before)
    expect(form.pack).toBeNull()
    const zip = filled(e, { priType: 4, subType: 41, pack: upload('skin.zip') })
    zip.subType = 43
    dropStaleImagePack(zip, e, before)
    expect(zip.pack).not.toBeNull()
  })

  it('联机大厅自动选配置中的第一个次类别（不筛选），保存时提交它', () => {
    const e = withSubTypes(SUB_TYPES)
    expect(lobbySubType(e)).toBe(62)
    const form = filled(e, { priType: 6, subType: 62, modSecondType: null, labels: [] })
    expect(toFormInput(form, e, visibility(form, e)).subType).toBe(62)
  })

  it('皮肤次类别有体型选项时必填，支持字符串与整数（含 0）；无体型选项的次类别隐藏并提交 null', () => {
    const e = withSubTypes(SUB_TYPES)
    const skin = filled(e, {
      priType: 4,
      subType: 41,
      modSecondType: null,
      labels: [],
      mountCall: null,
      pack: upload('skin.png')
    })
    expect(visibility(skin, e).bodyType).toBe(true)
    expect(bodyTypeOptions(skin, e)).toEqual([
      { value: 'normal', label: '标准（4像素手臂）' },
      { value: 0, label: '纤细（3像素手臂）' }
    ])
    expect(issuesOf(e, skin).map((i) => i.key)).toEqual(['editor.rules.bodyType'])
    expect(issuesOf(e, { ...skin, bodyType: 'stale' }).map((i) => i.key)).toEqual([
      'editor.rules.bodyType'
    ])
    const pickedZero = { ...skin, bodyType: 0 }
    expect(issuesOf(e, pickedZero)).toEqual([])
    expect(toFormInput(pickedZero, e, visibility(pickedZero, e)).bodyType).toBe(0)

    const noBody = { ...skin, subType: 43, bodyType: 'normal' }
    expect(visibility(noBody, e).bodyType).toBe(false)
    expect(issuesOf(e, noBody)).toEqual([])
    expect(toFormInput(noBody, e, visibility(noBody, e)).bodyType).toBeNull()
  })
})
