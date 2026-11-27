import { describe, expect, it } from 'vitest'
import { createLevelDat, editLevelDat, parseLevelDat } from './level-dat'

/** 测试用的小端 NBT 写入：只覆盖测试里用到的标签。 */
type Value =
  | { tag: 'byte' | 'int'; value: number }
  | { tag: 'long'; value: bigint }
  | { tag: 'string'; value: string }
  | { tag: 'intList'; value: number[] }
  | { tag: 'compound'; value: Record<string, Value> }

const TAGS = { byte: 1, int: 3, long: 4, string: 8, intList: 9, compound: 10 } as const

function str(text: string): Buffer {
  const body = Buffer.from(text, 'utf8')
  const head = Buffer.alloc(2)
  head.writeUInt16LE(body.length)
  return Buffer.concat([head, body])
}

function payload(v: Value): Buffer {
  switch (v.tag) {
    case 'byte':
      return Buffer.from([v.value])
    case 'int': {
      const b = Buffer.alloc(4)
      b.writeInt32LE(v.value)
      return b
    }
    case 'long': {
      const b = Buffer.alloc(8)
      b.writeBigInt64LE(v.value)
      return b
    }
    case 'string':
      return str(v.value)
    case 'intList': {
      const head = Buffer.alloc(5)
      head.writeUInt8(TAGS.int)
      head.writeInt32LE(v.value.length, 1)
      return Buffer.concat([head, ...v.value.map((n) => payload({ tag: 'int', value: n }))])
    }
    case 'compound':
      return Buffer.concat([
        ...Object.entries(v.value).map(([name, child]) =>
          Buffer.concat([Buffer.from([TAGS[child.tag]]), str(name), payload(child)])
        ),
        Buffer.from([0])
      ])
  }
}

function levelDat(root: Record<string, Value>): Uint8Array {
  const body = Buffer.concat([
    Buffer.from([TAGS.compound]),
    str(''),
    payload({ tag: 'compound', value: root })
  ])
  const header = Buffer.alloc(8)
  header.writeInt32LE(10)
  header.writeInt32LE(body.length, 4)
  return Buffer.concat([header, body])
}

describe('parseLevelDat', () => {
  it('读出名称、模式、种子、版本、上次游玩与开启的实验性玩法', () => {
    const bytes = levelDat({
      LevelName: { tag: 'string', value: '空白地图' },
      GameType: { tag: 'int', value: 1 },
      Generator: { tag: 'int', value: 2 },
      RandomSeed: { tag: 'long', value: -42n },
      LastPlayed: { tag: 'long', value: 1_700_000_000n },
      lastOpenedWithVersion: { tag: 'intList', value: [1, 21, 130, 2, 0] },
      MinimumCompatibleClientVersion: { tag: 'intList', value: [1, 18, 0, 0, 0] },
      experiments: {
        tag: 'compound',
        value: {
          experiments_ever_used: { tag: 'byte', value: 1 },
          gametest: { tag: 'byte', value: 1 },
          data_driven_items: { tag: 'byte', value: 0 }
        }
      }
    })
    expect(parseLevelDat(bytes)).toEqual({
      name: '空白地图',
      gameType: 1,
      difficulty: null,
      generator: 2,
      seed: '-42',
      lastOpenedWith: '1.21.130',
      minimumClient: '1.18.0',
      lastPlayed: 1_700_000_000_000,
      cheats: null,
      rules: {},
      experiments: { gametest: true, data_driven_items: false }
    })
  })

  it('缺少的字段为 null，截断或不是复合标签时返回 null', () => {
    const bytes = levelDat({ GameType: { tag: 'int', value: 0 } })
    expect(parseLevelDat(bytes)).toMatchObject({ name: null, gameType: 0, seed: null })
    expect(parseLevelDat(bytes.subarray(0, bytes.length - 3))).toBeNull()
    expect(parseLevelDat(new Uint8Array(4))).toBeNull()
    const notCompound = Buffer.from(bytes)
    notCompound[8] = TAGS.string
    expect(parseLevelDat(notCompound)).toBeNull()
  })
})

describe('editLevelDat 与 createLevelDat', () => {
  it('只改指定字段，其余原样写回；不改时字节不变', () => {
    const bytes = levelDat({
      LevelName: { tag: 'string', value: '旧' },
      GameType: { tag: 'int', value: 1 },
      keepinventory: { tag: 'byte', value: 1 }
    })
    expect(Buffer.from(editLevelDat(bytes, {}) ?? []).equals(Buffer.from(bytes))).toBe(true)
    const next = editLevelDat(bytes, {
      name: '新',
      gameType: 0,
      cheats: true,
      rules: { keepinventory: false },
      experiments: { gametest: true }
    })
    expect(next && parseLevelDat(next)).toMatchObject({
      name: '新',
      gameType: 0,
      cheats: true,
      rules: { keepinventory: false },
      experiments: { gametest: true }
    })
    expect(editLevelDat(new Uint8Array(4), { name: 'x' })).toBeNull()
  })

  it('新世界带上选项与默认字段', () => {
    const level = createLevelDat({
      name: '新世界',
      gameType: 2,
      difficulty: 3,
      generator: 2,
      seed: 123n,
      now: 1_700_000_000,
      cheats: false
    })
    expect(parseLevelDat(level)).toMatchObject({
      name: '新世界',
      gameType: 2,
      difficulty: 3,
      generator: 2,
      seed: '123',
      cheats: false,
      lastPlayed: 1_700_000_000_000
    })
  })
})
