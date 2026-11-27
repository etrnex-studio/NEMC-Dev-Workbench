/**
 * 新世界 level.dat 的字段、类型与默认值：取自开发包 1.21.130 经游戏创建的世界（只有字段与默认值）。
 * 名称、游戏模式、难度、世界类型、种子与时间由创建时的选项覆盖。
 */
import type { Compound, Tag } from './nbt'

/** level.dat 文件头的存储版本。 */
export const STORAGE_VERSION = 10

const GAME_VERSION = [1, 21, 130, 0, 0]

const FLAT_LAYERS =
  '{"biome_id":1,"block_layers":[{"block_name":"minecraft:bedrock","count":1},{"block_name":"minecraft:dirt","count":2},{"block_name":"minecraft:grass_block","count":1}],"encoding_version":6,"preset_id":null,"structure_options":null,"world_version":"version.post_1_18"}\n'

const byte = (v: number): Tag => ({ t: 'byte', v })
const int = (v: number): Tag => ({ t: 'int', v })
const long = (v: bigint): Tag => ({ t: 'long', v })
const float = (v: number): Tag => ({ t: 'float', v })
const string = (v: string): Tag => ({ t: 'string', v })
const ints = (v: readonly number[]): Tag => ({ t: 'list', of: 'int', v: v.map(int) })
const compound = (entries: readonly (readonly [string, Tag])[]): Tag => ({
  t: 'compound',
  v: new Map(entries)
})

const UNSET = -2147483648

const ABILITIES = compound([
  ['attackmobs', byte(0)],
  ['attackplayers', byte(0)],
  ['build', byte(1)],
  ['doorsandswitches', byte(0)],
  ['flySpeed', float(0.05)],
  ['flying', byte(0)],
  ['instabuild', byte(0)],
  ['invulnerable', byte(0)],
  ['lightning', byte(0)],
  ['mayfly', byte(0)],
  ['mine', byte(1)],
  ['op', byte(0)],
  ['opencontainers', byte(0)],
  ['teleport', byte(0)],
  ['verticalFlySpeed', float(1)],
  ['walkSpeed', float(0.1)]
])

/** 游戏规则类开关（字节）的默认值。 */
const RULES: readonly (readonly [string, number])[] = [
  ['bonusChestEnabled', 0],
  ['bonusChestSpawned', 0],
  ['cheatsEnabled', 0],
  ['commandblockoutput', 1],
  ['commandblocksenabled', 1],
  ['commandsEnabled', 0],
  ['dodaylightcycle', 1],
  ['doentitydrops', 1],
  ['dofiretick', 1],
  ['doimmediaterespawn', 0],
  ['doinsomnia', 1],
  ['dolimitedcrafting', 0],
  ['domobloot', 1],
  ['domobspawning', 1],
  ['dotiledrops', 1],
  ['doweathercycle', 1],
  ['drowningdamage', 1],
  ['educationFeaturesEnabled', 0],
  ['falldamage', 1],
  ['firedamage', 1],
  ['freezedamage', 1],
  ['hasBeenLoadedInCreative', 0],
  ['hasLockedBehaviorPack', 0],
  ['hasLockedResourcePack', 0],
  ['immutableWorld', 0],
  ['isCreatedInEditor', 0],
  ['isExportedFromEditor', 0],
  ['isFromLockedTemplate', 0],
  ['isFromWorldTemplate', 0],
  ['isRandomSeedAllowed', 0],
  ['isSingleUseWorld', 0],
  ['isWorldTemplateOptionLocked', 0],
  ['keepinventory', 0],
  ['locatorbar', 1],
  ['mobgriefing', 1],
  ['naturalregeneration', 1],
  ['neteaseEncryptFlag', 0],
  ['projectilescanbreakblocks', 1],
  ['pvp', 1],
  ['recipesunlock', 1],
  ['requiresCopiedPackRemovalCheck', 0],
  ['respawnblocksexplode', 1],
  ['sendcommandfeedback', 1],
  ['showbordereffect', 1],
  ['showcoordinates', 0],
  ['showdaysplayed', 0],
  ['showdeathmessages', 1],
  ['showrecipemessages', 1],
  ['showtags', 1],
  ['spawnMobs', 0],
  ['startWithMapEnabled', 0],
  ['texturePacksRequired', 0],
  ['tntexplodes', 1],
  ['tntexplosiondropdecay', 0],
  ['useMsaGamertagsOnly', 0]
]

export interface NewLevelOptions {
  readonly name: string
  /** 0 生存、1 创造、2 冒险。 */
  readonly gameType: number
  /** 0 和平、1 简单、2 普通、3 困难。 */
  readonly difficulty: number
  /** 1 无限、2 平坦。 */
  readonly generator: number
  /** 允许作弊（commandsEnabled 与 cheatsEnabled）。 */
  readonly cheats: boolean
  readonly seed: bigint
  /** 秒。 */
  readonly now: number
}

/** 不随创建选项变化的字段。 */
const FIXED: readonly (readonly [string, Tag])[] = [
  ['BiomeOverride', string('')],
  ['CenterMapsToOrigin', byte(0)],
  ['ConfirmedPlatformLockedContent', byte(0)],
  ['FlatWorldLayers', string(FLAT_LAYERS)],
  ['ForceGameType', byte(0)],
  ['HasUncompleteWorldFileOnDisk', byte(0)],
  ['InventoryVersion', string('1.21.2')],
  ['IsHardcore', byte(0)],
  ['LANBroadcast', byte(1)],
  ['LANBroadcastIntent', byte(1)],
  ['LimitedWorldOriginX', int(UNSET)],
  ['LimitedWorldOriginY', int(UNSET)],
  ['LimitedWorldOriginZ', int(UNSET)],
  ['MinimumCompatibleClientVersion', ints(GAME_VERSION)],
  ['MultiplayerGame', byte(1)],
  ['MultiplayerGameIntent', byte(1)],
  ['NetherScale', int(8)],
  ['NetworkVersion', int(686)],
  ['Platform', int(2)],
  ['PlatformBroadcastIntent', int(3)],
  ['PlayerHasDied', byte(0)],
  ['SpawnV1Villagers', byte(0)],
  ['SpawnX', int(UNSET)],
  ['SpawnY', int(UNSET)],
  ['SpawnZ', int(UNSET)],
  ['StorageVersion', int(STORAGE_VERSION)],
  ['Time', long(0n)],
  ['WorldVersion', int(1)],
  ['XBLBroadcastIntent', int(3)],
  ['abilities', ABILITIES],
  ['currentTick', long(0n)],
  ['daylightCycle', int(0)],
  ['editorWorldType', int(0)],
  ['eduOffer', int(0)],
  [
    'experiments',
    compound([
      ['experiments_ever_used', byte(0)],
      ['saved_with_toggled_experiments', byte(0)]
    ])
  ],
  ['functioncommandlimit', int(10000)],
  ['lastOpenedWithVersion', ints(GAME_VERSION)],
  ['lightningLevel', float(0)],
  ['lightningTime', int(96000)],
  ['limitedWorldDepth', int(16)],
  ['limitedWorldWidth', int(16)],
  ['maxcommandchainlength', int(65535)],
  ['neteaseStrongholdSelectedChunks', { t: 'list', of: 'end', v: [] }],
  ['permissionsLevel', int(1)],
  ['playerPermissionsLevel', int(1)],
  ['playerssleepingpercentage', int(100)],
  ['prid', string('')],
  ['rainLevel', float(0)],
  ['rainTime', int(48000)],
  ['randomtickspeed', int(1)],
  ['serverChunkTickRange', int(4)],
  ['spawnradius', int(10)],
  ['worldStartCount', long(0n)],
  ['world_policies', compound([])]
]

/** 新世界的根复合标签。 */
export function newLevel(o: NewLevelOptions): Compound {
  const chosen: (readonly [string, Tag])[] = [
    ['Difficulty', int(o.difficulty)],
    ['GameType', int(o.gameType)],
    ['Generator', int(o.generator)],
    ['LastPlayed', long(BigInt(o.now))],
    ['LevelName', string(o.name)],
    ['RandomSeed', long(o.seed)]
  ]
  const cheats = new Set(['cheatsEnabled', 'commandsEnabled'])
  const rules = RULES.map(
    ([name, v]) => [name, byte(cheats.has(name) ? Number(o.cheats) : v)] as const
  )
  return new Map([...FIXED, ...chosen, ...rules].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}
