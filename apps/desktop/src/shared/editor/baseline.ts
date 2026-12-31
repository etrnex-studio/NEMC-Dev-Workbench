/** 无头端（MCP 等）使用的组件基线转换、局部补丁合并与校验文案格式化。 */
import type {
  EditorContextView,
  EditorFormInput,
  EditorItemView,
  MediaRef,
  ResourceRef
} from '../dto/editor'
import type { EditorFormPatch } from './editor-form.schema'
import {
  emptyMedia,
  formFromItem,
  emptyForm,
  type EditorEnv,
  type EditorForm,
  type MediaState,
  type PackageState,
  type Variant
} from './form'
import { toFormInput } from './input'
import { lobbySubType } from './options'
import { defaultPriceRank, isPaid } from './price'
import type { Issue } from './validate'
import { PRI, rankMode, visibility } from './visibility'

/** MCP 仅持有 uploadId 时使用的占位文件名；真实扩展名由主进程 preflight-save 校验。 */
export const PENDING_PACK_NAME = '__pending__'

interface EditorReadonlyEcho {
  readonly itemId: string
  readonly version: string
  readonly normalNumber: string
  readonly vanityNumber: string
  readonly status: string
  readonly onlineTime: number | null
  readonly discountActivityStatus: string
  readonly playPlanExpireAt: number | null
  readonly demoId: string
  readonly vipOnly: boolean
  readonly mainCity: boolean
  readonly lobbySync: boolean
  readonly guides: EditorItemView['guides']
}

interface EditableItemMediaPresent {
  readonly proof: boolean
  readonly banner: boolean
  readonly video: boolean
  readonly cover: boolean
  readonly achievementBackground: boolean
  readonly channels: readonly number[]
  readonly resources: readonly {
    readonly id: string
    readonly name: string
    readonly addVersion: boolean
  }[]
}

export interface EditableItemView {
  readonly itemId: string
  readonly readonly: EditorReadonlyEcho
  readonly editableForm: EditorFormInput
  readonly mediaPresent: EditableItemMediaPresent
}

export function toEditableItemView(
  ctx: EditorContextView,
  item: EditorItemView,
  now = Date.now()
): EditableItemView {
  const variant: Variant = ctx.user.canSyncPc ? 'new' : 'legacy'
  const env: EditorEnv = { ctx, item, variant, now }
  const form = formFromItem(item, env)
  const raw = toFormInput(form, env, visibility(form, env))
  return {
    itemId: item.itemId,
    readonly: {
      itemId: item.itemId,
      version: item.version,
      normalNumber: item.normalNumber,
      vanityNumber: item.vanityNumber,
      status: item.status,
      onlineTime: item.onlineTime,
      discountActivityStatus: item.discountActivityStatus,
      playPlanExpireAt: item.playPlanExpireAt,
      demoId: item.demoId,
      vipOnly: item.vipOnly,
      mainCity: item.mainCity,
      lobbySync: item.lobbySync,
      guides: item.guides
    },
    editableForm: {
      ...raw,
      info: item.info,
      tags: [...item.tags]
    },
    mediaPresent: {
      proof: item.proof.present,
      banner: item.banner.present,
      video: item.video.present,
      cover: item.cover.present,
      achievementBackground: item.lobby.achievementBackground.present,
      channels: item.channels.filter((c) => c.media.present).map((c) => c.id),
      resources: item.resources.map((r) => ({ id: r.id, name: r.name, addVersion: r.addVersion }))
    }
  }
}

function mediaStateOf(ref: MediaRef, prev?: MediaState): MediaState {
  if (ref === null) return emptyMedia()
  if (ref.kind === 'keep') {
    return { ref: { kind: 'keep' }, url: prev?.url ?? '', name: prev?.name ?? '' }
  }
  return { ref: { kind: 'upload', uploadId: ref.uploadId }, url: '', name: '' }
}

function resourceStateOf(ref: ResourceRef, prev: PackageState | null): PackageState {
  if (ref.kind === 'keep') {
    const keepName = prev?.ref.kind === 'keep' && prev.ref.id === ref.id ? prev.name : '__keep__'
    return { ref: { kind: 'keep', id: ref.id }, name: keepName, addVersion: ref.addVersion }
  }
  return {
    ref: { kind: 'upload', uploadId: ref.uploadId },
    name: PENDING_PACK_NAME,
    addVersion: ref.addVersion
  }
}

function applyMembershipPatch(form: EditorForm, patch: EditorFormPatch): void {
  if (patch.domainServer !== undefined && patch.domainServer !== null) {
    form.domainServer = patch.domainServer
  }
  if (patch.removeDomainReason !== undefined) form.removeDomainReason = patch.removeDomainReason
  if (patch.collection === false) {
    form.inCollection = false
    form.collection = null
  } else if (patch.collection !== undefined && patch.collection !== null) {
    form.inCollection = true
    form.collection = patch.collection
  }
  if (patch.officialItem !== undefined && patch.officialItem !== null) {
    form.officialItem = patch.officialItem
  }
  if (patch.joint === false) {
    form.jointActivity = false
    form.jointName = ''
    form.jointTags = []
  } else if (patch.joint !== undefined && patch.joint !== null) {
    form.jointActivity = true
    form.jointName = patch.joint.name
    form.jointTags = [...patch.joint.tags]
  }
}

function applyContentPatch(form: EditorForm, patch: EditorFormPatch): void {
  if (patch.activityDesc !== undefined) form.activityDesc = patch.activityDesc
  if (patch.syncPc !== undefined && patch.syncPc !== null) form.syncPc = patch.syncPc
  if (patch.info !== undefined && patch.info !== null) form.info = patch.info
  if (patch.guides !== undefined) {
    form.guides = patch.guides.map((g) => ({
      id: g.tempId,
      status: '',
      title: g.title,
      html: g.html
    }))
  }
  if (patch.updateSummary !== undefined) form.updateSummary = patch.updateSummary
  if (patch.weakOffline !== undefined && patch.weakOffline !== null) {
    form.weakOffline = patch.weakOffline.enabled
    form.weakOfflineReason = patch.weakOffline.reason
  }
}

function applyBasicsPatch(form: EditorForm, patch: EditorFormPatch): void {
  if (patch.name !== undefined) form.name = patch.name
  applyMembershipPatch(form, patch)
  if (patch.original !== undefined) form.original = patch.original
  if (patch.proof !== undefined) form.proof = mediaStateOf(patch.proof, form.proof)
  if (patch.tags !== undefined && patch.tags !== null) form.tags = [...patch.tags]
  if (patch.prerequisiteId !== undefined) {
    form.prerequisite =
      patch.prerequisiteId === null
        ? null
        : { id: patch.prerequisiteId, name: form.prerequisite?.name ?? '' }
  }
  applyContentPatch(form, patch)
}

function syncPriceTypeChange(form: EditorForm, patch: EditorFormPatch): void {
  if (patch.priceType === undefined || patch.priceType === form.priceType) return
  form.priceType = patch.priceType
  if (patch.priceRank === undefined) {
    form.priceRank = defaultPriceRank(patch.priceType)
    form.channelPriceRank = form.priceRank
  }
  if (patch.price === undefined) form.price = isPaid(patch.priceType) ? 10 : 0
}

function syncDefaultOrRankPrice(form: EditorForm, patch: EditorFormPatch, env: EditorEnv): void {
  if (patch.price !== undefined) {
    form.price = patch.price
    return
  }
  if (form.priceType === 'free' || form.priceType === 'nosale') {
    form.price = 0
    if (patch.priceRank === undefined) form.priceRank = defaultPriceRank(form.priceType)
    return
  }
  if (rankMode(env) && form.priceType === 'diamond' && form.priceRank >= 0) {
    form.price = env.ctx.priceRanks[form.priceRank]?.price ?? form.price
  }
}

function applyPricingPatch(form: EditorForm, patch: EditorFormPatch, env: EditorEnv): void {
  syncPriceTypeChange(form, patch)
  if (patch.priceRank !== undefined) form.priceRank = patch.priceRank
  syncDefaultOrRankPrice(form, patch, env)
  if (patch.channelPrice !== undefined && patch.channelPrice !== null) {
    form.channelPrice = patch.channelPrice.price
    form.channelPriceRank = patch.channelPrice.rank
  }
  if (patch.discounts !== undefined) form.discounts = patch.discounts.map((d) => ({ ...d }))
}

function applyAchievementPatch(
  form: EditorForm,
  achievement: NonNullable<EditorFormPatch['lobby']>['achievement']
): void {
  if (achievement === false) {
    form.lobby.achievement = false
    form.lobby.achievementConfig = null
    form.lobby.achievementBackground = emptyMedia()
    return
  }
  if (achievement === undefined || achievement === null) return
  form.lobby.achievement = true
  if (achievement.config !== undefined) {
    form.lobby.achievementConfig = resourceStateOf(achievement.config, form.lobby.achievementConfig)
  }
  if (achievement.background !== undefined) {
    form.lobby.achievementBackground = mediaStateOf(
      achievement.background,
      form.lobby.achievementBackground
    )
  }
}

function applyLobbyPatch(form: EditorForm, patchLobby: EditorFormPatch['lobby']): void {
  if (patchLobby === undefined || patchLobby === null) return
  if (patchLobby.antiCheat !== undefined) form.lobby.antiCheat = patchLobby.antiCheat
  if (patchLobby.commercial !== undefined) form.lobby.commercial = patchLobby.commercial
  if (patchLobby.sync !== undefined && patchLobby.sync !== null) form.lobby.sync = patchLobby.sync
  applyAchievementPatch(form, patchLobby.achievement)
  if (patchLobby.players !== undefined && patchLobby.players !== null) {
    form.lobby.minNum = patchLobby.players.min
    form.lobby.maxNum = patchLobby.players.max
    form.lobby.forceMaxNum = patchLobby.players.limit
  }
  if (patchLobby.tags !== undefined && patchLobby.tags !== null) {
    form.lobby.tags = [...patchLobby.tags]
  }
  if (patchLobby.competitive !== undefined) form.lobby.competitive = patchLobby.competitive
}

function applyResourceMetaPatch(form: EditorForm, patch: EditorFormPatch): void {
  if (patch.playPlan === false) {
    form.playPlan = false
    form.playPlanMonths = null
  } else if (patch.playPlan !== undefined && patch.playPlan !== null) {
    form.playPlan = true
    form.playPlanMonths = patch.playPlan.months
  }
  if (patch.ea !== undefined && patch.ea !== null) form.ea = patch.ea
  if (patch.mountCall !== undefined && patch.mountCall !== null) form.mountCall = patch.mountCall
  if (patch.modVersion !== undefined && patch.modVersion !== null) {
    form.modVersion = patch.modVersion
  }
  if (patch.bodyType !== undefined) form.bodyType = patch.bodyType
}

function applyCategoryPatch(form: EditorForm, patch: EditorFormPatch, env: EditorEnv): void {
  if (patch.priType !== undefined) form.priType = patch.priType
  if (patch.subType !== undefined) form.subType = patch.subType
  if (form.priType === PRI.lobby && form.subType === null && patch.subType === undefined) {
    form.subType = lobbySubType(env)
  }
  if (patch.modSecondType !== undefined) form.modSecondType = patch.modSecondType
  if (patch.effects === null) {
    form.priEffect = null
    form.subEffect = null
  } else if (patch.effects !== undefined) {
    form.priEffect = patch.effects.pri
    form.subEffect = patch.effects.sub
  }
  if (patch.labels !== undefined) form.labels = [...patch.labels]
  if (patch.rarity !== undefined) form.rarity = patch.rarity
  applyResourceMetaPatch(form, patch)
  applyLobbyPatch(form, patch.lobby)
}

function applyMediaPatch(form: EditorForm, patch: EditorFormPatch): void {
  if (patch.resources !== undefined) {
    const first = patch.resources[0]
    form.pack = first ? resourceStateOf(first, form.pack) : null
  }
  if (patch.channels !== undefined) {
    const next = { ...form.channels }
    for (const [slotId, ref] of Object.entries(patch.channels)) {
      next[slotId] = mediaStateOf(ref, next[slotId])
    }
    form.channels = next
  }
  if (patch.banner !== undefined) form.banner = mediaStateOf(patch.banner, form.banner)
  if (patch.video === null) {
    form.video = emptyMedia()
    form.cover = emptyMedia()
  } else if (patch.video !== undefined) {
    if (patch.video.video !== undefined) form.video = mediaStateOf(patch.video.video, form.video)
    if (patch.video.cover !== undefined) form.cover = mediaStateOf(patch.video.cover, form.cover)
  }
}

export function mergeEditorFormPatch(
  ctx: EditorContextView,
  item: EditorItemView | null,
  patch: EditorFormPatch
): { readonly form: EditorForm; readonly input: EditorFormInput; readonly env: EditorEnv } {
  const variant: Variant = patch.variant ?? (ctx.user.canSyncPc ? 'new' : 'legacy')
  const env: EditorEnv = { ctx, item, variant, now: Date.now() }
  const form = item ? formFromItem(item, env) : emptyForm(env)
  applyBasicsPatch(form, patch)
  applyPricingPatch(form, patch, env)
  applyCategoryPatch(form, patch, env)
  if (form.priType === PRI.prerequisite && !form.priceType) {
    form.priceType = 'free'
    form.price = 0
    form.priceRank = defaultPriceRank('free')
  }
  applyMediaPatch(form, patch)
  const input = toFormInput(form, env, visibility(form, env))
  return { form, input, env }
}

const ISSUE_MESSAGES: Readonly<Record<string, string>> = {
  'editor.rules.name': '请输入组件名称',
  'editor.rules.removeReason': '请填写移出“我的山头”专区的原因',
  'editor.rules.collection': '请输入合集名称',
  'editor.rules.original': '请选择是否原创作品',
  'editor.rules.proof': '请上传搬运/合作证明截图',
  'editor.rules.jointName': '请选择官方联动内容',
  'editor.rules.jointTags': '请选择官方联动类型',
  'editor.rules.priceType': '请选择定价类型',
  'editor.rules.priceRank': '请选择定价档位',
  'editor.rules.channelPrice': '渠道平台价格不能低于官方渠道价格',
  'editor.rules.info': '请填写组件详情描述（info）',
  'editor.rules.infoTooLong': '组件详情超出字数上限（1000 字）',
  'editor.rules.weakReason': '请输入弱下架原因',
  'editor.rules.priType': '请选择主类别（priType）',
  'editor.rules.subType': '请选择次类别（subType）',
  'editor.rules.modSecond': '请选择次类别(新)（modSecondType）',
  'editor.rules.labelsMax': '推荐标签（labels）最多选择 3 个',
  'editor.rules.labelsPlay': '请至少选择一个玩法标签（1xx）',
  'editor.rules.labelsTheme': '请至少选择一个主题标签（2xx）',
  'editor.rules.effects': '请选择主特效类别与次特效类别（effects）',
  'editor.rules.rarity': '请选择资源品级（rarity）',
  'editor.rules.playPlanMonths': '请选择加入畅玩计划期限（playPlan）',
  'editor.rules.lobbyTags': '请选择至少一个联机大厅专区分类（lobby.tags）',
  'editor.rules.achievementConfig': '请上传成就配置资源包（lobby.achievement.config）',
  'editor.rules.achievementBackground': '请上传用户成就页面图片（lobby.achievement.background）',
  'editor.rules.mountCall': '请选择是否开启坐骑召唤功能（mountCall）',
  'editor.rules.bodyType': '请选择有效的皮肤体型（bodyType）',
  'editor.rules.pack': '请上传组件资源包（resources）',
  'editor.rules.images': '请按当前类别要求上传所有必填展示图槽位（channels）',
  'editor.rules.needCover': '上传视频时必须同时上传视频封面图（video.cover）',
  'editor.rules.needVideo': '上传视频封面图时必须同时上传视频（video.video）'
}

export function formatValidationIssues(issues: readonly Issue[]): string {
  return issues
    .map((issue) => {
      const detail =
        issue.key === 'editor.rules.packType'
          ? `资源包格式不符合当前类别要求，应为：${issue.params?.['list'] ?? ''}`
          : (ISSUE_MESSAGES[issue.key] ?? issue.key)
      return `- ${issue.field}（${issue.section}）：${detail}`
    })
    .join('\n')
}
