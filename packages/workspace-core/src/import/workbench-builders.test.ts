import { describe, expect, it } from 'vitest'
import { parseWorkbench, serializeWorkbench } from '../config/workbench'
import type { WorkCandidate } from '../mcstudio/scan'
import type { ProjectSummary } from './workbench-builders'
import { workbenchForRegistration, workbenchFromMcStudio } from './workbench-builders'

const ID = '01JD7Q2V9K6Q3W8Y5N4M2R1T0S'

const summary: ProjectSummary = {
  type: 'addon',
  packs: [
    { path: 'behavior_packs/farm', kind: 'behavior' },
    { path: 'resource_packs/farm', kind: 'resource' }
  ]
}

const candidate: WorkCandidate = {
  configDir: '/studio/work/u',
  contentDir: '/studio/work/u',
  config: {
    uid: '0123456789abcdef',
    name: '  农场作品  ',
    description: '说明',
    type: 7,
    typeName: 'AddOn',
    language: 'cpp',
    customWorkDir: '',
    versions: ['1.0.0'],
    tags: ['农场', '农场', ' ', '长'.repeat(40), ...Array.from({ length: 30 }, (_, i) => `t${i}`)],
    updatedAt: null
  },
  mapped: { type: 'addon' },
  unsavedChanges: false,
  customDirMissing: false,
  hasGit: false
}

describe('workbenchFromMcStudio', () => {
  it('取作品的名称、简介、标签与类型，UID 只记在来源中', () => {
    const file = workbenchFromMcStudio(candidate, summary, { id: ID, workbenchVersion: '0.1.0' })
    expect(file).toMatchObject({
      version: 1,
      id: ID,
      name: '农场作品',
      description: '说明',
      type: 'addon',
      packs: [
        { path: 'behavior_packs/farm', kind: 'behavior' },
        { path: 'resource_packs/farm', kind: 'resource' }
      ],
      createdWith: { method: 'mcstudio', source: 'mcstudio:0123456789abcdef', workbench: '0.1.0' },
      bindings: [],
      relations: []
    })
    expect(file.tags[0]).toBe('农场')
    expect(file.tags[1]).toBe('长'.repeat(32))
    expect(file.tags).toHaveLength(20)
  })

  it('生成的文件可以被再次读取', () => {
    const file = workbenchFromMcStudio(candidate, summary, { id: ID, workbenchVersion: '0.1.0' })
    expect(parseWorkbench(serializeWorkbench(file))).toEqual({ kind: 'ok', value: file })
  })

  it('名称为空时使用默认名，过长时截断', () => {
    const empty = { ...candidate, config: { ...candidate.config, name: '' } }
    const long = { ...candidate, config: { ...candidate.config, name: '名'.repeat(80) } }
    const context = { id: ID, workbenchVersion: '0.1.0' }
    expect(workbenchFromMcStudio(empty, summary, context).name).toBe('未命名项目')
    expect(workbenchFromMcStudio(long, summary, context).name).toBe('名'.repeat(64))
  })
})

describe('workbenchForRegistration', () => {
  it('按识别结果生成登记用的 workbench.json', () => {
    const file = workbenchForRegistration(
      { ...summary, type: 'texture', packs: summary.packs.slice(1) },
      { id: ID, name: '我的材质', workbenchVersion: '0.1.0' }
    )
    expect(file).toEqual({
      version: 1,
      id: ID,
      name: '我的材质',
      description: '',
      type: 'texture',
      packs: [{ path: 'resource_packs/farm', kind: 'resource' }],
      tags: [],
      createdWith: { method: 'register', workbench: '0.1.0' },
      bindings: [],
      relations: [],
      appearance: {},
      publish: { uuidPerComponent: true }
    })
    expect(parseWorkbench(serializeWorkbench(file)).kind).toBe('ok')
  })

  it('原位置登记 MC Studio 目录时保留作品元数据与 mcstudio 来源标记', () => {
    const file = workbenchForRegistration(
      {
        ...summary,
        markers: {
          workbench: null,
          mcstudio: candidate.config,
          hasLegacyRootWorkbench: false
        }
      },
      { id: ID, name: 'Si', workbenchVersion: '0.1.0' }
    )
    expect(file).toMatchObject({
      name: 'Si',
      description: '说明',
      type: 'addon',
      createdWith: { method: 'mcstudio', source: 'mcstudio:0123456789abcdef', workbench: '0.1.0' }
    })
    expect(parseWorkbench(serializeWorkbench(file)).kind).toBe('ok')
  })
})
