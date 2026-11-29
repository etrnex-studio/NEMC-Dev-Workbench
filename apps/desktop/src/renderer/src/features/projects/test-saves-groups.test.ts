import { describe, expect, it } from 'vitest'
import type { TestSaveView } from '../../../../shared/dto/testing'
import { groupTestSaves } from './test-saves-groups'

function save(id: string, projectId: string): TestSaveView {
  return {
    id,
    projectId,
    name: `存档-${id}`,
    isolation: 'full',
    mcdkSession: `nw-${id}`,
    options: {
      gameMode: 'creative',
      worldType: 'flat',
      seed: null,
      cheats: true,
      keepInventory: true,
      daylightCycle: true,
      weatherCycle: true
    },
    resetWorld: false,
    devpackVersion: null,
    devpackPath: null,
    extraProjectIds: [],
    createdAt: 1,
    lastLaunchedAt: null,
    lastError: null,
    worldExists: false,
    iconUrl: '',
    instance: null,
    snapshots: []
  }
}

describe('groupTestSaves', () => {
  it('多个已移除项目的测试存档合并到同一个板块并排在最后', () => {
    const saves = [
      save('s1', 'removed-a'),
      save('s2', 'p1'),
      save('s3', 'removed-b'),
      save('s4', 'p2'),
      save('s5', 'p1'),
      save('s6', 'removed-a')
    ]
    const names = new Map([
      ['p1', '项目一'],
      ['p2', '项目二']
    ])
    const groups = groupTestSaves(saves, names, '已移除的项目')
    expect(groups.map((g) => ({ id: g.id, known: g.known, name: g.name }))).toEqual([
      { id: 'p1', known: true, name: '项目一' },
      { id: 'p2', known: true, name: '项目二' },
      { id: '__removed__', known: false, name: '已移除的项目' }
    ])
    expect(groups[0]?.saves.map((s) => s.id)).toEqual(['s2', 's5'])
    expect(groups[1]?.saves.map((s) => s.id)).toEqual(['s4'])
    expect(groups[2]?.saves.map((s) => s.id)).toEqual(['s1', 's3', 's6'])
  })

  it('全部项目都存在时不产生已移除板块', () => {
    const groups = groupTestSaves([save('s1', 'p1')], new Map([['p1', '项目一']]), '已移除的项目')
    expect(groups).toHaveLength(1)
    expect(groups[0]?.known).toBe(true)
  })
})
