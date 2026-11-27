/**
 * 基岩版 level.dat：8 字节文件头（存储版本与正文长度，小端）之后是一个小端 NBT 复合标签。
 * 读出界面显示的摘要；修改只改指定字段，其余字段的类型、顺序与值原样写回；也可以生成新世界的 level.dat。
 */
import { newLevel, STORAGE_VERSION, type NewLevelOptions } from './level-defaults'
import { readRoot, writeRoot, type Compound, type Tag } from './nbt'

export type { NewLevelOptions } from './level-defaults'

const HEADER = 8

/** 信息页可以开关的游戏规则（level.dat 中的字节字段）。 */
export const GAME_RULES = [
  'keepinventory',
  'domobspawning',
  'dodaylightcycle',
  'doweathercycle',
  'dofiretick',
  'mobgriefing',
  'showcoordinates',
  'showdeathmessages'
] as const
export type GameRule = (typeof GAME_RULES)[number]

// 实验性玩法复合标签里记录状态而不是玩法的键
const EXPERIMENT_META = new Set(['experiments_ever_used', 'saved_with_toggled_experiments'])

export interface LevelSummary {
  readonly name: string | null
  /** 0 生存、1 创造、2 冒险、6 旁观。 */
  readonly gameType: number | null
  /** 0 和平、1 简单、2 普通、3 困难。 */
  readonly difficulty: number | null
  /** 0 旧版有限、1 无限、2 平坦。 */
  readonly generator: number | null
  /** 64 位种子，用十进制文本表示。 */
  readonly seed: string | null
  /** 例如 1.20.30。 */
  readonly lastOpenedWith: string | null
  readonly minimumClient: string | null
  /** 毫秒时间戳。 */
  readonly lastPlayed: number | null
  readonly cheats: boolean | null
  readonly rules: Readonly<Partial<Record<GameRule, boolean>>>
  /** 实验性玩法的开关（键名 → 是否开启）。 */
  readonly experiments: Readonly<Record<string, boolean>>
}

/** 要修改的字段；没给的不动。种子与世界类型只应在世界还没进入过时修改（由调用方判断）。 */
export interface LevelChange {
  readonly name?: string
  readonly gameType?: number
  readonly difficulty?: number
  readonly cheats?: boolean
  readonly rules?: Readonly<Partial<Record<GameRule, boolean>>>
  readonly experiments?: Readonly<Record<string, boolean>>
  readonly seed?: string
  readonly generator?: number
}

interface LevelFile {
  readonly version: number
  readonly root: Compound
}

function readLevel(bytes: Uint8Array): LevelFile | null {
  if (bytes.length <= HEADER) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  try {
    return { version: view.getInt32(0, true), root: readRoot(bytes, HEADER) }
  } catch {
    return null
  }
}

function writeLevel(file: LevelFile): Uint8Array {
  const body = writeRoot(file.root)
  const out = new Uint8Array(HEADER + body.length)
  const view = new DataView(out.buffer)
  view.setInt32(0, file.version, true)
  view.setInt32(4, body.length, true)
  out.set(body, HEADER)
  return out
}

const num = (tag: Tag | undefined): number | null =>
  tag && (tag.t === 'byte' || tag.t === 'short' || tag.t === 'int') ? tag.v : null

const flag = (tag: Tag | undefined): boolean | null => {
  const v = num(tag)
  return v === null ? null : v !== 0
}

/** 版本列表取前三段，例如 [1, 20, 30, 2, 0] → 1.20.30。 */
function versionOf(tag: Tag | undefined): string | null {
  if (tag?.t !== 'list') return null
  const parts = tag.v.slice(0, 3).flatMap((v) => (v.t === 'int' ? [v.v] : []))
  return parts.length ? parts.join('.') : null
}

function experimentsOf(tag: Tag | undefined): Record<string, boolean> {
  if (tag?.t !== 'compound') return {}
  const out: Record<string, boolean> = {}
  for (const [key, value] of tag.v) {
    if (!EXPERIMENT_META.has(key) && value.t === 'byte') out[key] = value.v !== 0
  }
  return out
}

function summaryOf(root: Compound): LevelSummary {
  const name = root.get('LevelName')
  const seed = root.get('RandomSeed')
  const lastPlayed = root.get('LastPlayed')
  const rules: Partial<Record<GameRule, boolean>> = {}
  for (const rule of GAME_RULES) {
    const value = flag(root.get(rule))
    if (value !== null) rules[rule] = value
  }
  return {
    name: name?.t === 'string' ? name.v : null,
    gameType: num(root.get('GameType')),
    difficulty: num(root.get('Difficulty')),
    generator: num(root.get('Generator')),
    seed: seed?.t === 'long' ? seed.v.toString() : null,
    lastOpenedWith: versionOf(root.get('lastOpenedWithVersion')),
    minimumClient: versionOf(root.get('MinimumCompatibleClientVersion')),
    lastPlayed: lastPlayed?.t === 'long' ? Number(lastPlayed.v) * 1000 : null,
    cheats: flag(root.get('commandsEnabled')),
    rules,
    experiments: experimentsOf(root.get('experiments'))
  }
}

export function parseLevelDat(bytes: Uint8Array): LevelSummary | null {
  const file = readLevel(bytes)
  return file ? summaryOf(file.root) : null
}

/** 改一个数值字段：已有时沿用它的标签类型，没有时开关类用字节、其余用整数新建。 */
function setNumber(root: Compound, field: { key: string; flag: boolean }, value: number): void {
  const current = root.get(field.key)
  const fallback = field.flag ? 'byte' : 'int'
  const t = current && (current.t === 'byte' || current.t === 'int') ? current.t : fallback
  root.set(field.key, { t, v: value })
}

const int = (key: string) => ({ key, flag: false })
const flagOf = (key: string) => ({ key, flag: true })

function applyExperiments(root: Compound, change: Readonly<Record<string, boolean>>): void {
  const current = root.get('experiments')
  const map: Compound = current?.t === 'compound' ? new Map(current.v) : new Map()
  for (const [key, on] of Object.entries(change)) map.set(key, { t: 'byte', v: Number(on) })
  // 游戏在开过实验性玩法后会记下这两项
  if (Object.values(change).some(Boolean)) {
    map.set('experiments_ever_used', { t: 'byte', v: 1 })
    map.set('saved_with_toggled_experiments', { t: 'byte', v: 1 })
  }
  root.set('experiments', { t: 'compound', v: map })
}

function applyChange(root: Compound, change: LevelChange): void {
  if (change.name !== undefined) root.set('LevelName', { t: 'string', v: change.name })
  if (change.gameType !== undefined) setNumber(root, int('GameType'), change.gameType)
  if (change.difficulty !== undefined) setNumber(root, int('Difficulty'), change.difficulty)
  if (change.generator !== undefined) setNumber(root, int('Generator'), change.generator)
  if (change.seed !== undefined) root.set('RandomSeed', { t: 'long', v: BigInt(change.seed) })
  if (change.cheats !== undefined) {
    setNumber(root, flagOf('commandsEnabled'), Number(change.cheats))
    setNumber(root, flagOf('cheatsEnabled'), Number(change.cheats))
  }
  for (const [rule, on] of Object.entries(change.rules ?? {})) {
    if (on !== undefined) setNumber(root, flagOf(rule), Number(on))
  }
  if (change.experiments) applyExperiments(root, change.experiments)
}

/** 修改 level.dat；无法解析时返回 null（调用方不写文件）。 */
export function editLevelDat(bytes: Uint8Array, change: LevelChange): Uint8Array | null {
  const file = readLevel(bytes)
  if (!file) return null
  const root = new Map(file.root)
  applyChange(root, change)
  return writeLevel({ version: file.version, root })
}

/** 生成新世界的 level.dat。 */
export function createLevelDat(options: NewLevelOptions): Uint8Array {
  return writeLevel({ version: STORAGE_VERSION, root: newLevel(options) })
}

/** 随机的 64 位种子（十进制文本）。 */
export function randomSeed(random: () => number = Math.random): string {
  const high = BigInt(Math.floor(random() * 2 ** 32))
  const low = BigInt(Math.floor(random() * 2 ** 32))
  return BigInt.asIntN(64, (high << 32n) | low).toString()
}
