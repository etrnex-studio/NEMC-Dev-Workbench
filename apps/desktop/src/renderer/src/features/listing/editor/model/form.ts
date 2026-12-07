import type {
  BodyTypeId,
  EditorContextView,
  EditorDiscount,
  EditorItemView,
  MediaRef,
  MediaView
} from '../../../../../../shared/dto/editor'

export type Variant = 'new' | 'legacy'

/** 图片或视频：ref 决定保存时保留、换新还是移除；url 与 name 只用于显示。 */
export interface MediaState {
  ref: MediaRef
  url: string
  name: string
}

export interface PackageState {
  ref: { kind: 'keep'; id: string } | { kind: 'upload'; uploadId: string }
  name: string
  addVersion: boolean
}

/** 联机大厅专属项（主类别 6，以及同步了联机大厅的地图）。 */
interface LobbyState {
  antiCheat: boolean
  commercial: boolean
  /** is_sync：只在详情里原本已开启时显示。 */
  sync: boolean
  achievement: boolean
  achievementConfig: PackageState | null
  achievementBackground: MediaState
  /** 建议游戏人数（0 表示不限）与房间限制人数。 */
  minNum: number
  maxNum: number
  forceMaxNum: number
  tags: number[]
  competitive: boolean
}

/** 攻略：已有组件的攻略只有标题与状态；新建组件的攻略是本地草稿，随保存提交。 */
export interface GuideRow {
  id: string
  status: string
  title: string
  /** 新建组件的攻略草稿内容（HTML）；已有组件的攻略为 null。 */
  html: string | null
}

export interface EditorForm {
  name: string
  domainServer: boolean
  removeDomainReason: string
  inCollection: boolean
  collection: { id: number; name: string } | null
  officialItem: boolean
  original: boolean | null
  proof: MediaState
  jointActivity: boolean | null
  jointName: string
  jointTags: string[]
  tags: string[]
  prerequisite: { id: string; name: string } | null
  activityDesc: string
  syncPc: boolean
  priceType: string
  price: number
  priceRank: number
  channelPrice: number
  channelPriceRank: number
  discounts: EditorDiscount[]
  /** 详情（HTML）；未编辑时保持平台原文。 */
  info: string
  guides: GuideRow[]
  updateSummary: string
  weakOffline: boolean
  weakOfflineReason: string
  priType: number | null
  subType: number | null
  modSecondType: number | null
  priEffect: number | null
  subEffect: number | null
  labels: number[]
  rarity: number | null
  playPlan: boolean
  playPlanMonths: number | null
  ea: boolean
  mountCall: boolean | null
  modVersion: string | null
  bodyType: BodyTypeId | null
  lobby: LobbyState
  pack: PackageState | null
  channels: Record<string, MediaState>
  banner: MediaState
  video: MediaState
  cover: MediaState
}

/** 页面的静态环境：上下文、原详情（新建为 null）与表单版本。 */
export interface EditorEnv {
  readonly ctx: EditorContextView
  readonly item: EditorItemView | null
  readonly variant: Variant
  readonly now: number
}

export const emptyMedia = (): MediaState => ({ ref: null, url: '', name: '' })

const emptyLobby = (): LobbyState => ({
  antiCheat: false,
  commercial: false,
  sync: false,
  achievement: false,
  achievementConfig: null,
  achievementBackground: emptyMedia(),
  minNum: 0,
  maxNum: 0,
  forceMaxNum: 10,
  tags: [],
  competitive: false
})

const kept = (media: MediaView): MediaState =>
  media.present ? { ref: { kind: 'keep' }, url: media.url, name: '' } : emptyMedia()

/** 新建时 modAPI 默认值：过了发布时间改用新版本。 */
function defaultModVersion(ctx: EditorContextView, now: number): string {
  const v = ctx.modVersion
  return v.releaseAt !== null && now >= v.releaseAt && v.releaseVersion
    ? v.releaseVersion
    : v.defaultVersion
}

export function emptyForm(env: EditorEnv): EditorForm {
  return {
    name: '',
    domainServer: false,
    removeDomainReason: '',
    inCollection: false,
    collection: null,
    officialItem: false,
    // 新版新建默认“否”，旧版两项都不选
    original: env.variant === 'new' ? false : null,
    proof: emptyMedia(),
    jointActivity: null,
    jointName: '',
    jointTags: [],
    tags: [],
    prerequisite: null,
    activityDesc: '',
    syncPc: false,
    priceType: '',
    price: 0,
    priceRank: -100,
    channelPrice: 0,
    channelPriceRank: -100,
    discounts: [],
    info: '',
    guides: [],
    updateSummary: '',
    weakOffline: false,
    weakOfflineReason: '',
    priType: null,
    subType: null,
    modSecondType: null,
    priEffect: null,
    subEffect: null,
    labels: [],
    rarity: null,
    playPlan: false,
    playPlanMonths: null,
    ea: false,
    mountCall: null,
    modVersion: defaultModVersion(env.ctx, env.now),
    bodyType: null,
    lobby: emptyLobby(),
    pack: null,
    channels: {},
    banner: emptyMedia(),
    video: emptyMedia(),
    cover: emptyMedia()
  }
}

function basics(item: EditorItemView): Partial<EditorForm> {
  return {
    name: item.name,
    domainServer: item.domainServer,
    inCollection: item.collectionId !== 0,
    collection: item.collectionId ? { id: item.collectionId, name: item.collectionName } : null,
    officialItem: item.officialItem,
    original: item.original,
    proof: kept(item.proof),
    jointActivity: item.jointActivity,
    jointName: item.jointName,
    jointTags: [...item.jointTags],
    tags: [...item.tags],
    prerequisite: item.prerequisite,
    activityDesc: item.activityDesc,
    syncPc: item.syncPc
  }
}

function pricing(item: EditorItemView): Partial<EditorForm> {
  return {
    priceType: item.priceType,
    price: item.price,
    priceRank: item.priceRank,
    channelPrice: item.channelPrice,
    channelPriceRank: item.channelPriceRank,
    discounts: [...item.discounts]
  }
}

function resource(item: EditorItemView): Partial<EditorForm> {
  const res = item.resources[0]
  return {
    priType: item.priType,
    subType: item.subType,
    modSecondType: item.modSecondType,
    priEffect: item.priEffect,
    subEffect: item.subEffect,
    labels: [...item.labels],
    rarity: item.rarity,
    playPlan: item.playPlan,
    playPlanMonths: item.playPlanMonths,
    ea: item.ea,
    mountCall: item.mountCall,
    // 编辑时为空回填 1.22（网页端写死）
    modVersion: item.modVersion || '1.22',
    bodyType: item.bodyType,
    lobby: lobby(item),
    pack: res
      ? { ref: { kind: 'keep', id: res.id }, name: res.name, addVersion: res.addVersion }
      : null
  }
}

function lobby(item: EditorItemView): LobbyState {
  const l = item.lobby
  const config = l.achievementConfig
  return {
    antiCheat: l.antiCheat,
    commercial: l.commercial,
    sync: item.lobbySync,
    achievement: l.achievement,
    achievementConfig: config
      ? { ref: { kind: 'keep', id: config.id }, name: config.name, addVersion: config.addVersion }
      : null,
    achievementBackground: kept(l.achievementBackground),
    minNum: l.minNum,
    maxNum: l.maxNum,
    forceMaxNum: l.forceMaxNum,
    tags: [...l.tags],
    competitive: l.competitive
  }
}

function media(item: EditorItemView): Partial<EditorForm> {
  return {
    channels: Object.fromEntries(item.channels.map((c) => [String(c.id), kept(c.media)])),
    banner: kept(item.banner),
    video: item.video.present ? { ref: { kind: 'keep' }, url: '', name: '' } : emptyMedia(),
    cover: kept(item.cover)
  }
}

export function formFromItem(item: EditorItemView, env: EditorEnv): EditorForm {
  return {
    ...emptyForm(env),
    ...basics(item),
    ...pricing(item),
    info: item.info,
    guides: item.guides.map((g) => ({ ...g, html: null })),
    updateSummary: item.updateSummary,
    weakOffline: item.weakOffline,
    weakOfflineReason: item.weakOfflineReason,
    ...resource(item),
    ...media(item)
  }
}
