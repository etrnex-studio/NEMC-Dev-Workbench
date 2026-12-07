import type { SubTypeConfig } from '../../../../../../shared/dto/editor'
import { findSubType } from '../../../../../../shared/editor-package'
import type { EditorEnv, EditorForm } from './form'

export const PRI = {
  map: 1,
  addon: 2,
  texture: 3,
  skin: 4,
  gift: 5,
  lobby: 6,
  prerequisite: 9
} as const
export const PAID_TYPES = ['diamond', 'point', 'unrestricted_diamond']
const GUIDE_TYPES: readonly number[] = [PRI.map, PRI.addon, PRI.texture]
const ONLINE_STATUSES = ['online', 'init', 'reject']
const FOUR_D_SKIN = 18

/** 当前次类别的配置；联机大厅找不到时改查地图的次类别（与网页端一致）。 */
const subTypeConfig = (form: EditorForm, env: EditorEnv): SubTypeConfig | undefined =>
  findSubType(env.ctx.consts, form.priType, form.subType)

/** 是否在档位模式：钻石只能从档位中选择价格。 */
export const rankMode = (env: EditorEnv): boolean =>
  env.ctx.priceRankSwitch || env.ctx.user.usePriceRank

function basicFlags(form: EditorForm, env: EditorEnv) {
  const isNew = env.variant === 'new'
  const prerequisite = form.priType === PRI.prerequisite
  return {
    domain: isNew,
    removeReason: isNew && env.item?.domainServer === true && !form.domainServer,
    collection: env.ctx.collectionSwitch,
    officialItem: env.ctx.user.canSetOfficialItem,
    proof: form.original === false && !prerequisite,
    // 旧版判断写成 v-if="OfficialLinkage"，空列表也会显示
    joint: isNew ? env.ctx.joint.length > 0 : true,
    tags: isNew && !env.ctx.user.tagLimited,
    prerequisite: isNew ? !prerequisite && env.ctx.user.prerequisiteSwitch : !prerequisite,
    syncPc: isNew
  }
}

const EA_TYPES: readonly (number | null)[] = [PRI.map, PRI.addon]
const MOUNT_TYPES: readonly (number | null)[] = [PRI.map, PRI.addon, PRI.lobby]

/** 先行版：新建时看账号开关，编辑时只对已有试玩模组的组件显示。 */
function eaVisible(form: EditorForm, env: EditorEnv): boolean {
  if (env.variant !== 'new' || !EA_TYPES.includes(form.priType)) return false
  return env.item === null ? env.ctx.user.eaEnabled : Boolean(env.item.demoId)
}

function categoryFlags(form: EditorForm, env: EditorEnv) {
  const isNew = env.variant === 'new'
  const pri = form.priType
  return {
    subType: pri !== PRI.lobby && pri !== PRI.prerequisite,
    modSecond: isNew && pri === PRI.addon,
    labels: isNew && pri === PRI.addon,
    rarity: form.subType === FOUR_D_SKIN,
    lobbyDesc: pri === PRI.lobby
  }
}

function resourceFlags(form: EditorForm, env: EditorEnv) {
  const sub = subTypeConfig(form, env)
  const pri = form.priType
  return {
    effects: sub?.isEffect === true,
    playPlan:
      env.variant === 'new' &&
      pri !== null &&
      GUIDE_TYPES.includes(pri) &&
      form.priceType === 'diamond',
    ea: eaVisible(form, env),
    mountCall: MOUNT_TYPES.includes(pri),
    modVersion: sub?.modVersion === true,
    bodyType: (sub?.bodyTypes?.length ?? 0) > 0,
    // fp_type 键存在且为假值时为 false：不显示资源包
    pack: sub?.fpType !== false
  }
}

/**
 * 联机大厅专属项：反作弊与商业化只在联机大厅；同步项只在详情里原本已开启同步时出现；
 * 人数与专区分类看 haslobby（次类别带 lobby，或 is_sync）。
 */
function lobbyFlags(form: EditorForm, env: EditorEnv) {
  const pri = form.priType
  const isLobby = pri === PRI.lobby
  const synced = env.item?.lobbySync === true && form.subType !== null
  const achievement = isLobby && env.ctx.achievementPermission
  return {
    lobbyBasics: isLobby,
    lobbySync: isLobby && synced,
    mapSync: pri === PRI.map && synced,
    lobbyMapType: isLobby && form.lobby.sync,
    achievement,
    achievementFiles: achievement && form.lobby.achievement,
    lobbyPlayers: subTypeConfig(form, env)?.lobby === true || form.lobby.sync
  }
}

function mediaFlags(form: EditorForm, env: EditorEnv) {
  const prerequisite = form.priType === PRI.prerequisite
  const sub = subTypeConfig(form, env)
  return {
    images: !prerequisite,
    banner: !prerequisite && form.priType !== PRI.skin,
    video: !prerequisite && sub?.video !== false
  }
}

export type Visibility = ReturnType<typeof visibility>

/** 各字段与分区的显示条件（docs/internal/platform/features/components.md §4.7、§4.8）。 */
export function visibility(form: EditorForm, env: EditorEnv) {
  const isNew = env.variant === 'new'
  const item = env.item
  const pri = form.priType
  return {
    ...basicFlags(form, env),
    ...categoryFlags(form, env),
    ...resourceFlags(form, env),
    ...lobbyFlags(form, env),
    ...mediaFlags(form, env),
    price: pri !== PRI.prerequisite,
    guide: isNew && pri !== null && GUIDE_TYPES.includes(pri),
    online: item !== null && ONLINE_STATUSES.includes(item.status) && item.onlineTime !== null
  }
}
