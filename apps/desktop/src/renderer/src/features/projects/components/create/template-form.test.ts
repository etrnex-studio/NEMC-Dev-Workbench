import { describe, expect, it } from 'vitest'
import {
  blankTemplate,
  namespaceFrom,
  namespaceValid,
  packsOf,
  templateValid,
  toCreateInput
} from './template-form'
import { renderTree } from './tree-preview'
import { seedValid } from './world-settings'

describe('命名空间', () => {
  it('由名称生成：小写、非字母数字换成下划线、去掉开头的数字', () => {
    expect(namespaceFrom('Star Farm 2')).toBe('star_farm_2')
    expect(namespaceFrom('2077 Mod-Pack!')).toBe('mod_pack')
    expect(namespaceFrom('星露农场')).toBe('my_addon')
    expect(namespaceFrom('a'.repeat(40))).toHaveLength(32)
  })

  it('校验：小写字母开头，2 到 32 位', () => {
    expect(namespaceValid('farm_2')).toBe(true)
    expect(namespaceValid('f')).toBe(false)
    expect(namespaceValid('2farm')).toBe(false)
    expect(namespaceValid('Farm')).toBe(false)
    expect(namespaceValid(`a${'b'.repeat(32)}`)).toBe(false)
  })
})

describe('模板表单', () => {
  const filled = { ...blankTemplate(true), name: ' 星露 ', namespace: 'star' }

  it('材质包只有资源包，地图固定两种包', () => {
    expect(packsOf({ ...filled, type: 'texture' })).toEqual({
      behavior: false,
      resource: true,
      locked: true
    })
    expect(packsOf({ ...filled, type: 'map', includeBehavior: false })).toMatchObject({
      behavior: true,
      resource: true
    })
  })

  it('附加包至少包含一个包，名称必填', () => {
    expect(templateValid(filled)).toBe(true)
    expect(templateValid({ ...filled, includeBehavior: false, includeResource: false })).toBe(false)
    expect(templateValid({ ...filled, name: '  ' })).toBe(false)
  })

  it('提交内容去掉首尾空白，并按类型决定包', () => {
    expect(toCreateInput({ ...filled, type: 'texture' })).toMatchObject({
      name: '星露',
      includeBehavior: false,
      includeResource: true
    })
  })

  it('只有世界类型提交世界设置，种子留空为随机', () => {
    expect(toCreateInput({ ...filled, type: 'addon' }).world).toBeNull()
    expect(toCreateInput({ ...filled, type: 'lobby' }).world).toEqual({
      gameType: 1,
      difficulty: 2,
      generator: 1,
      seed: null,
      cheats: true
    })
    const world = { ...filled.world, seed: ' -42 ', gameType: 0 }
    expect(toCreateInput({ ...filled, type: 'map', world }).world).toMatchObject({
      gameType: 0,
      seed: '-42'
    })
  })

  it('世界类型的种子只能是整数，其他类型不检查', () => {
    const world = { ...filled.world, seed: '12a' }
    expect(templateValid({ ...filled, type: 'map', world })).toBe(false)
    expect(templateValid({ ...filled, type: 'addon', world })).toBe(true)
    const long = { ...world, seed: '1'.repeat(21) }
    expect(templateValid({ ...filled, type: 'map', world: long })).toBe(false)
  })
})

describe('世界设置', () => {
  it('种子：留空或不超过 20 位的整数，可带负号', () => {
    expect(seedValid('')).toBe(true)
    expect(seedValid('  ')).toBe(true)
    expect(seedValid('-9223372036854775808')).toBe(true)
    expect(seedValid('1.5')).toBe(false)
    expect(seedValid('--1')).toBe(false)
  })
})

describe('文件树预览', () => {
  it('画出连线并把注释对齐到同一列', () => {
    const text = renderTree('root/', [
      { name: '.git/', note: 'repo' },
      { name: 'behavior_pack/', children: [{ name: 'manifest.json' }] },
      { name: 'workbench.json', note: 'marker' }
    ])
    expect(text.split('\n')).toEqual([
      'root/',
      '├─ .git/           # repo',
      '├─ behavior_pack/',
      '│  └─ manifest.json',
      '└─ workbench.json  # marker'
    ])
  })
})
