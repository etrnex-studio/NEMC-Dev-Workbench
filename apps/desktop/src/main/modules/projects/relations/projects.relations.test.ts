import { describe, expect, it } from 'vitest'
import type { ProjectPackView } from '../../../../shared/dto/projects'
import type { WorkbenchRelation } from '@workbench/workspace-core'
import {
  dependencyRelations,
  prerequisiteClosure,
  prerequisitesOf,
  projectRelations,
  wouldCycle,
  type GraphNode
} from './projects.relations'

const pack = (uuid: string, version: string, deps: [string, string][] = []): ProjectPackView => ({
  path: 'bp',
  kind: 'behavior',
  name: 'p',
  description: '',
  uuid,
  version,
  minEngine: '',
  dependencies: deps.map(([u, v]) => ({ uuid: u, version: v }))
})

const node = (
  id: string,
  packs: ProjectPackView[] = [],
  relations: WorkbenchRelation[] = []
): GraphNode => ({ id, name: `名称 ${id}`, packs, relations })

const rel = (project: string, repo?: string): WorkbenchRelation => ({
  type: 'depends',
  project,
  name: `记录的 ${project}`,
  ...(repo ? { repo } : {})
})

const A = '01JA0000000000000000000000'
const B = '01JB0000000000000000000000'
const C = '01JC0000000000000000000000'
const GONE = '01JZ0000000000000000000000'

describe('项目依赖关系', () => {
  it('按 header.uuid 匹配依赖，同一对项目只记一条，并检查最低版本', () => {
    const relations = dependencyRelations([
      node('core', [pack('u-core', '1.2.0')]),
      node('ext', [
        pack('u-ext', '1.0.0', [
          ['u-core', '1.3.0'],
          ['u-core', '1.0.0'],
          ['u-other', '1.0.0']
        ])
      ]),
      node('self', [pack('u-a', '1.0.0', [['u-a', '1.0.0']])])
    ])
    expect(relations).toEqual([
      {
        from: 'ext',
        to: 'core',
        type: 'depends',
        source: 'manifest',
        constraint: '1.3.0',
        ok: false
      }
    ])
  })
})

describe('.mcwb 中的前置关系', () => {
  const nodes = [
    node(
      A,
      [pack('u-a', '1.0.0', [['u-b', '1.0.0']])],
      [rel(B), rel(GONE, 'https://github.com/x/gone.git')]
    ),
    node(B, [pack('u-b', '1.0.0')], [rel(C)]),
    node(C, [pack('u-c', '1.0.0')])
  ]
  const graph = projectRelations(nodes)

  it('记录优先，同一对项目的 manifest 识别并入，不再重复', () => {
    expect(graph.relations.filter((r) => r.from === A)).toEqual([
      { from: A, to: B, type: 'depends', source: 'workbench', constraint: '1.0.0', ok: true }
    ])
  })

  it('本机没有登记的前置列为缺失，带上记录的名称与仓库', () => {
    expect(graph.missing).toEqual([
      { from: A, project: GONE, name: `记录的 ${GONE}`, repo: 'https://github.com/x/gone.git' }
    ])
    expect(prerequisitesOf(A, nodes, graph).map((p) => [p.project, p.present])).toEqual([
      [B, true],
      [GONE, false]
    ])
  })

  it('开发测试逐层带上前置，并能发现循环', () => {
    expect(prerequisiteClosure(A, graph.relations)).toEqual([B, C])
    expect(wouldCycle(C, A, graph.relations)).toBe(true)
    expect(wouldCycle(A, C, graph.relations)).toBe(false)
  })
})
