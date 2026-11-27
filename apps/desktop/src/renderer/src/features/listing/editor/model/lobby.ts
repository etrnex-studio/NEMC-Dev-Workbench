/**
 * 联机大厅专属项的联动与提交（docs/internal/platform/features/components.md §4.7.5“联机大厅专属项”）：
 * 商业化、同步、成就、建议游戏人数与房间限制人数、专区分类。
 */
import type { LobbyFormInput, ResourceRef } from '../../../../../../shared/dto/editor'
import { emptyMedia, type EditorEnv, type EditorForm, type PackageState } from './form'
import type { Visibility } from './visibility'

/** 网页端按标题找“竞技模式”：选中它时只保留这一项。 */
const COMPETITIVE_TITLE = '竞技模式'

/** 选“支持”商业化：取消同步，价格档位改为 -1（与网页端相同）。 */
export function setCommercial(form: EditorForm, value: boolean): void {
  form.lobby.commercial = value
  if (value) {
    form.lobby.sync = false
    form.priceRank = -1
  }
}

function clearCompetitive(form: EditorForm): void {
  if (!form.lobby.competitive) return
  form.lobby.tags = []
  form.lobby.competitive = false
}

/** 联机大厅“同时上架资源中心-地图”：开启时次类别换成地图的第一个并关闭商业化，关闭时换回联机大厅的第一个。 */
export function setLobbySync(form: EditorForm, env: EditorEnv, value: boolean): void {
  form.lobby.sync = value
  const subTypes = env.ctx.consts.subTypes
  if (value) {
    form.subType = subTypes['1']?.[0]?.id ?? null
    form.lobby.commercial = false
    clearCompetitive(form)
  } else {
    form.subType = subTypes['6']?.[0]?.id ?? null
  }
}

/** 地图“同时上架联机大厅”：关闭时清掉竞技模式。 */
export function setMapSync(form: EditorForm, value: boolean): void {
  form.lobby.sync = value
  if (!value) clearCompetitive(form)
}

/** 关闭成就时清空配置包与页面图片。 */
export function setAchievement(form: EditorForm, value: boolean): void {
  form.lobby.achievement = value
  if (value) return
  form.lobby.achievementConfig = null
  form.lobby.achievementBackground = emptyMedia()
}

/** “竞技模式”的 ID；还没有次类别或找不到时为 -1。 */
export function competitiveId(form: EditorForm, env: EditorEnv): number {
  if (!form.subType) return -1
  return env.ctx.consts.lobbyTags.find((t) => t.title === COMPETITIVE_TITLE)?.id ?? -1
}

/** 专区分类：选中竞技模式时只保留它并标为竞技。 */
export function setLobbyTags(form: EditorForm, env: EditorEnv, tags: readonly number[]): void {
  const competitive = competitiveId(form, env)
  const isCompetitive = tags.includes(competitive)
  form.lobby.tags = isCompetitive ? [competitive] : [...tags]
  form.lobby.competitive = isCompetitive
}

/**
 * 建议游戏人数（与网页端 handleLobbyNumChange 相同）：任一改为 0 时两者都为 0；超过房间限制人数时退回原值；
 * 改为 1 时按方向跳到 0 或 2；最小为 0 时最大也为 0；改最大且最小为 0 时最小为 2；保持最小 ≤ 最大。
 */
export function setPlayers(
  form: EditorForm,
  which: 'min' | 'max',
  input: { value: number; previous: number }
): void {
  const l = form.lobby
  const value = Math.floor(input.value)
  if (value === 0) {
    l.minNum = 0
    l.maxNum = 0
    return
  }
  if (value > l.forceMaxNum) {
    if (which === 'min') l.minNum = input.previous
    else l.maxNum = input.previous
    return
  }
  const stepped = value === 1 ? (input.previous > value ? 0 : 2) : value
  if (which === 'min') {
    l.minNum = stepped
    if (l.minNum === 0) l.maxNum = 0
    if (l.minNum > l.maxNum) l.maxNum = l.minNum
  } else {
    l.maxNum = stepped
    if (l.minNum === 0) l.minNum = 2
    if (l.minNum > l.maxNum) l.minNum = l.maxNum
  }
}

/** 房间限制人数改小到低于建议最大人数时，一起压低最大与最小。 */
export function setForceMax(form: EditorForm, value: number): void {
  const l = form.lobby
  l.forceMaxNum = value
  if (value < l.maxNum) {
    l.maxNum = value
    if (l.minNum > l.maxNum) l.minNum = l.maxNum
  }
}

const packRef = (pack: PackageState): ResourceRef =>
  pack.ref.kind === 'keep'
    ? { kind: 'keep', id: pack.ref.id, addVersion: pack.addVersion }
    : { kind: 'upload', uploadId: pack.ref.uploadId, addVersion: pack.addVersion }

/** 提交值：没有显示任何联机大厅项时为 null（保留原值）；成就没有权限时为 null。 */
export function lobbyInput(form: EditorForm, v: Visibility): LobbyFormInput | null {
  if (!v.lobbyBasics && !v.lobbyPlayers && !v.mapSync) return null
  const l = form.lobby
  const config = l.achievementConfig
  return {
    antiCheat: l.antiCheat,
    commercial: l.commercial,
    sync: v.lobbySync || v.mapSync ? l.sync : null,
    achievement: !v.achievement
      ? null
      : l.achievement && config
        ? { config: packRef(config), background: l.achievementBackground.ref }
        : false,
    players: v.lobbyPlayers ? { min: l.minNum, max: l.maxNum, limit: l.forceMaxNum } : null,
    tags: v.lobbyPlayers ? [...l.tags] : null,
    competitive: l.competitive
  }
}
