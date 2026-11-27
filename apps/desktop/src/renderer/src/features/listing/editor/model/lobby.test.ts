import { describe, expect, it } from 'vitest'
import type { EditorContextView, EditorItemView } from '../../../../../../shared/dto/editor'
import { emptyForm, type EditorEnv, type EditorForm } from './form'
import { toFormInput } from './input'
import { setCommercial, setForceMax, setLobbySync, setLobbyTags, setPlayers } from './lobby'
import { validate } from './validate'
import { visibility } from './visibility'

const subType = (id: number, lobby: boolean) => ({
  id,
  title: `s${id}`,
  fpType: null,
  video: null,
  modVersion: true,
  lobby,
  fileType: 'zip',
  fileTypes: ['zip'],
  eqSize: []
})

const ctx = (achievementPermission = true): EditorContextView =>
  ({
    user: {},
    consts: {
      priTypes: [],
      subTypes: { '1': [subType(11, false)], '6': [subType(61, true)] },
      channels: [],
      specialChannels: {},
      priceTypes: [],
      lobbyTags: [
        { id: 1, title: '休闲' },
        { id: 2, title: '生存' },
        { id: 3, title: '竞技模式' }
      ],
      itemTagLimit: 2
    },
    modVersion: { defaultVersion: '1.22', releaseVersion: '1.24', releaseAt: null },
    joint: [],
    tagLibrary: [],
    priceRanks: [],
    modApiOptions: [],
    collectionSwitch: false,
    priceRankSwitch: false,
    achievementPermission
  }) as unknown as EditorContextView

const env = (patch: Partial<EditorEnv> = {}): EditorEnv => ({
  ctx: ctx(),
  item: null,
  variant: 'new',
  now: 0,
  ...patch
})

const lobbyForm = (e: EditorEnv, patch: Partial<EditorForm> = {}): EditorForm => ({
  ...emptyForm(e),
  priType: 6,
  subType: 61,
  ...patch
})

/** 详情里原本已开启同步的组件（只用到 lobbySync 与 lobby.commercial）。 */
const synced = (commercial = false) =>
  ({ lobbySync: true, lobby: { commercial } }) as unknown as EditorItemView

describe('联机大厅专属项的显示', () => {
  it('联机大厅显示反作弊、商业化、成就（有权限时）与人数、专区分类；同步项只在原本已同步时出现', () => {
    const e = env()
    const v = visibility(lobbyForm(e), e)
    expect(v).toMatchObject({
      lobbyBasics: true,
      achievement: true,
      achievementFiles: false,
      lobbyPlayers: true,
      lobbySync: false,
      mapSync: false
    })
    expect(visibility(lobbyForm(e), env({ ctx: ctx(false) })).achievement).toBe(false)
    const was = env({ item: synced() })
    expect(visibility(lobbyForm(was), was).lobbySync).toBe(true)
    const map = { ...lobbyForm(was), priType: 1, subType: 11 }
    expect(visibility(map, was)).toMatchObject({ mapSync: true, lobbyBasics: false })
    const plain = { ...lobbyForm(e), priType: 1, subType: 11 }
    expect(visibility(plain, e)).toMatchObject({ mapSync: false, lobbyPlayers: false })
  })
})

describe('联机大厅专属项的联动', () => {
  it('建议游戏人数：改为 1 时按方向跳到 0 或 2，0 时两者都为 0，超过房间限制人数时退回', () => {
    const f = lobbyForm(env())
    setPlayers(f, 'min', { value: 1, previous: 0 })
    expect([f.lobby.minNum, f.lobby.maxNum]).toEqual([2, 2])
    setPlayers(f, 'max', { value: 6, previous: 2 })
    expect([f.lobby.minNum, f.lobby.maxNum]).toEqual([2, 6])
    setPlayers(f, 'min', { value: 1, previous: 2 })
    expect([f.lobby.minNum, f.lobby.maxNum]).toEqual([0, 0])
    setPlayers(f, 'max', { value: 4, previous: 0 })
    expect([f.lobby.minNum, f.lobby.maxNum]).toEqual([2, 4])
    setForceMax(f, 3)
    expect([f.lobby.minNum, f.lobby.maxNum, f.lobby.forceMaxNum]).toEqual([2, 3, 3])
    setPlayers(f, 'max', { value: 5, previous: 3 })
    expect(f.lobby.maxNum).toBe(3)
  })

  it('专区分类：选中竞技模式时只保留它；商业化开启时取消同步并把档位改为 -1', () => {
    const e = env()
    const f = lobbyForm(e)
    setLobbyTags(f, e, [1, 3])
    expect([f.lobby.tags, f.lobby.competitive]).toEqual([[3], true])
    setLobbyTags(f, e, [1, 2])
    expect([f.lobby.tags, f.lobby.competitive]).toEqual([[1, 2], false])
    f.lobby.sync = true
    setCommercial(f, true)
    expect([f.lobby.sync, f.priceRank]).toEqual([false, -1])
  })

  it('同时上架资源中心-地图：开启时次类别换成地图的第一个并关闭商业化、清掉竞技模式', () => {
    const e = env({ item: synced() })
    const f = lobbyForm(e)
    setLobbyTags(f, e, [3])
    f.lobby.commercial = true
    setLobbySync(f, e, true)
    expect(f).toMatchObject({
      subType: 11,
      lobby: { commercial: false, tags: [], competitive: false }
    })
    setLobbySync(f, e, false)
    expect(f.subType).toBe(61)
  })
})

describe('联机大厅专属项的校验与提交', () => {
  const keys = (e: EditorEnv, f: EditorForm) => validate(f, e, visibility(f, e)).map((i) => i.key)

  it('专区分类必填；开启成就时配置包与页面图片必填', () => {
    const e = env()
    const f = lobbyForm(e)
    expect(keys(e, f)).toContain('editor.rules.lobbyTags')
    f.lobby.tags = [1]
    f.lobby.achievement = true
    expect(keys(e, f)).toEqual(
      expect.arrayContaining([
        'editor.rules.achievementConfig',
        'editor.rules.achievementBackground'
      ])
    )
    expect(keys(e, f)).not.toContain('editor.rules.lobbyTags')
  })

  it('提交：显示的项都带上，成就关闭为 false；没有成就权限时为 null', () => {
    const e = env()
    const f = lobbyForm(e)
    f.lobby.tags = [2]
    f.lobby.antiCheat = true
    const input = toFormInput(f, e, visibility(f, e))
    expect(input.lobby).toEqual({
      antiCheat: true,
      commercial: false,
      sync: null,
      achievement: false,
      players: { min: 0, max: 0, limit: 10 },
      tags: [2],
      competitive: false
    })
    const noPermit = env({ ctx: ctx(false) })
    expect(toFormInput(f, noPermit, visibility(f, noPermit)).lobby?.achievement).toBeNull()
    const addon = { ...f, priType: 2, subType: 21 }
    expect(toFormInput(addon, e, visibility(addon, e)).lobby).toBeNull()
  })
})
