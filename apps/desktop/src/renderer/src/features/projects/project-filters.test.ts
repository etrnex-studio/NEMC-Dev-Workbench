import { describe, expect, it } from 'vitest'
import type { ProjectCard, ProjectRelationView } from '../../../../shared/dto/projects'
import {
  filterCounts,
  filterProjects,
  groupProjects,
  relatedMap,
  timeBucket,
  type ListContext
} from './project-filters'
import type { PlatformInfo } from './project-platform'

const NOW = new Date(2026, 10, 25, 15, 0).getTime()
const DAY = 24 * 60 * 60_000

const card = (id: string, patch: Partial<ProjectCard> = {}): ProjectCard => ({
  id,
  name: `项目 ${id}`,
  description: '',
  type: 'addon',
  location: 'library',
  path: `D:\\Library\\projects\\${id}`,
  health: 'ok',
  packCount: 1,
  version: '1.0.0',
  tags: [],
  bindingCount: 0,
  componentIds: [],
  packKinds: ['behavior'],
  iconUrl: '',
  coverPreset: 0,
  backgroundUrl: '',
  appearance: { cover: 'auto', background: 'cover', hasPackIcon: false },
  git: { isRepo: true, branch: 'main', changes: 0, nested: false },
  modifiedAt: NOW,
  addedAt: NOW,
  openedAt: null,
  ...patch
})

const info = (
  componentId: string,
  status: PlatformInfo['status'],
  version: string
): PlatformInfo => ({
  componentId,
  status,
  version,
  playPlan: false,
  category: 2
})

const relations: ProjectRelationView[] = [
  { from: 'b', to: 'a', type: 'depends', source: 'manifest', constraint: '1.0.0', ok: true }
]

const ctx: ListContext = {
  platform: new Map([
    ['100', info('100', 'online', '0.9.0')],
    ['200', info('200', 'reviewing', '1.0.0')],
    ['300', null]
  ]),
  relations
}

const list = [
  card('a', { bindingCount: 1, componentIds: ['100'] }),
  card('b', { bindingCount: 1, componentIds: ['200'], modifiedAt: NOW - DAY }),
  card('c', { health: 'missing_dir', modifiedAt: null, addedAt: NOW - 40 * DAY }),
  card('d', { modifiedAt: NOW - 3 * DAY, bindingCount: 1, componentIds: ['300'] })
]

describe('项目筛选与分组', () => {
  it('筛选条件与计数（平台状态与关系）', () => {
    expect(filterCounts(list, ctx)).toEqual({
      all: 4,
      update: 1,
      review: 1,
      todo: 0,
      unbound: 0,
      related: 2,
      attention: 1
    })
    const ids = (filter: Parameters<typeof filterProjects>[1]['filter'], keyword = '') =>
      filterProjects(list, { keyword, filter, ctx }).map((p) => p.id)
    expect(ids('update')).toEqual(['a'])
    expect(ids('all', '2 0 0')).toEqual(['b'])
  })

  it('按时间、状态与系列分组，空组省略', () => {
    expect(timeBucket(new Date(2026, 10, 25, 0, 1).getTime(), NOW)).toBe('today')
    expect(timeBucket(NOW - DAY, NOW)).toBe('yesterday')
    const keys = (by: 'time' | 'status' | 'series') =>
      groupProjects(list, { by, ctx, now: NOW }).map((g) => [g.key, g.items.map((p) => p.id)])
    expect(keys('time')).toEqual([
      ['today', ['a']],
      ['yesterday', ['b']],
      ['week', ['d']],
      ['older', ['c']]
    ])
    expect(keys('status')).toEqual([
      ['update', ['a']],
      ['review', ['b']],
      ['unbound', ['c']],
      ['other', ['d']]
    ])
    expect(keys('series')).toEqual([
      ['series-a', ['a', 'b']],
      ['solo', ['d', 'c']]
    ])
    expect([...relatedMap('a', relations)]).toEqual([['b', 'depends']])
  })
})
