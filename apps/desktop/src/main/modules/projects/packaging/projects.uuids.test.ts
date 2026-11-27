import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { isOk } from '@workbench/shared'
import { readManifest } from '@workbench/workspace-core'
import { cleanupTemps, createProject, setup } from '../__fixtures__/service-setup'
import { crossRefs } from './projects.uuid-plan'

afterEach(cleanupTemps)

const manifestOf = async (dir: string, pack: string) =>
  readManifest(await readFile(join(dir, pack, 'manifest.json'), 'utf8'))

const markerOf = async (dir: string) =>
  JSON.parse(await readFile(join(dir, '.mcwb', 'workbench.json'), 'utf8')) as {
    bindings: { componentId: string; uuids?: Record<string, string>; keepUuids?: boolean }[]
    publish: { sourceUuids?: string[]; uuidsReset?: boolean }
  }

const listOf = async (dir: string) =>
  JSON.parse(await readFile(join(dir, 'world_resource_packs.json'), 'utf8')) as {
    pack_id: string
  }[]

const uuidOf = async (dir: string, pack: string) => (await manifestOf(dir, pack))?.header.uuid ?? ''

describe('crossRefs', () => {
  const pack = (path: string, uuid: string, deps: string[] = []) => ({
    path,
    kind: 'behavior' as const,
    name: path,
    description: '',
    uuid,
    version: '1.0.0',
    minEngine: '',
    dependencies: deps.map((d) => ({ uuid: d, version: '1.0.0' }))
  })
  const node = (id: string, packs: ReturnType<typeof pack>[]) => ({
    id,
    name: id,
    packs,
    relations: []
  })

  it('其他项目的依赖与仍在使用这个 UUID 的包（不含自己）', () => {
    const nodes = [
      node('A', [pack('bp', 'u'), pack('rp', 'r', ['u'])]),
      node('B', [pack('bp', 'b', ['u'])]),
      node('C', [pack('bp', 'c')])
    ]
    expect(crossRefs(nodes, { id: 'A', path: 'bp' }, 'u')).toEqual({
      holders: [],
      refs: [{ id: 'B', name: 'B', paths: ['bp'] }]
    })
    const copied = [...nodes, node('D', [pack('copy', 'u')])]
    expect(crossRefs(copied, { id: 'A', path: 'bp' }, 'u').holders).toEqual([
      { project: 'D', path: 'copy' }
    ])
  })
})

describe('重新生成包的 UUID', () => {
  it('换掉 header 与模块 UUID，本项目的依赖与包列表随之改写（列表条目留在原位）', async () => {
    const { service } = await setup()
    const project = await createProject(service, '重随')
    const before = await manifestOf(project.path, 'resource_pack')
    const plan = await service.planUuids(project.id, 'resource_pack')
    expect(plan).toMatchObject({
      kind: 'ok',
      value: {
        uuid: before?.header.uuid,
        modules: 1,
        files: [
          'resource_pack/manifest.json',
          'behavior_pack/manifest.json',
          'world_resource_packs.json'
        ],
        resets: 0,
        others: [],
        kept: []
      }
    })
    const done = await service.regenerateUuids(project.id, 'resource_pack', [])
    expect(done.kind).toBe('ok')
    const after = await manifestOf(project.path, 'resource_pack')
    expect(after?.header.uuid).not.toBe(before?.header.uuid)
    expect(after?.modules[0]?.uuid).not.toBe(before?.modules[0]?.uuid)
    const bp = await manifestOf(project.path, 'behavior_pack')
    expect(bp?.dependencies.map((d) => d.uuid)).toEqual([after?.header.uuid])
    expect((await listOf(project.path)).map((e) => e.pack_id)).toEqual([after?.header.uuid])
  })

  it('推送的 UUID 设置重置为第一次推送前的状态，平台页提示；重新选择后提示消失', async () => {
    const { service } = await setup()
    const project = await createProject(service, '重置')
    await service.bind(project.id, '100')
    await service.setBindingUuids(project.id, '100', 'mapped')
    expect((await markerOf(project.path)).publish.sourceUuids).toHaveLength(4)
    expect(await service.planUuids(project.id, 'behavior_pack')).toMatchObject({
      value: { resets: 1 }
    })
    const done = await service.regenerateUuids(project.id, 'behavior_pack', [])
    expect(done).toMatchObject({
      kind: 'ok',
      value: { uuidsReset: true, bindings: [{ componentId: '100', uuids: 'unset' }] }
    })
    expect((await markerOf(project.path)).publish).toEqual({
      uuidPerComponent: true,
      uuidsReset: true
    })
    const chosen = await service.setBindingUuids(project.id, '100', 'source')
    expect(chosen).toMatchObject({ value: { uuidsReset: false } })
    expect((await markerOf(project.path)).publish.uuidsReset).toBeUndefined()
  })

  it('同一项目只能有一个组件沿用源码 UUID', async () => {
    const { service } = await setup()
    const project = await createProject(service, '两个组件')
    await service.bind(project.id, '100')
    await service.bind(project.id, '200')
    expect(await service.setBindingUuids(project.id, '100', 'source')).toMatchObject({ kind: 'ok' })
    expect(await service.setBindingUuids(project.id, '200', 'source')).toMatchObject({
      code: 'source_uuids_taken',
      params: { componentId: '100' }
    })
    expect(await service.setBindingUuids(project.id, '200', 'mapped')).toMatchObject({ kind: 'ok' })
  })

  it('无法解析的 manifest 时一个都不写', async () => {
    const { service } = await setup()
    const project = await createProject(service, '坏的')
    const bp = await uuidOf(project.path, 'behavior_pack')
    await writeFile(join(project.path, 'resource_pack', 'manifest.json'), '{ broken')
    expect(await service.regenerateUuids(project.id, 'behavior_pack', [])).toMatchObject({
      code: 'manifest_unreadable',
      params: { path: 'resource_pack' }
    })
    expect(await uuidOf(project.path, 'behavior_pack')).toBe(bp)
    expect(await service.planUuids(project.id, 'nope')).toMatchObject({ code: 'unknown_pack' })
  })
})

describe('跨项目的依赖', () => {
  it('本机没有包再使用原 UUID 时列出，只在确认后改写', async () => {
    const { service } = await setup()
    const core = await createProject(service, '核心库')
    const ext = await createProject(service, '扩展')
    await service.addPrerequisite(ext.id, core.id)
    const plan = await service.planUuids(core.id, 'behavior_pack')
    expect(plan).toMatchObject({
      value: {
        others: [{ id: ext.id, name: '扩展', files: ['behavior_pack/manifest.json'] }],
        kept: [],
        holders: []
      }
    })
    const old = await uuidOf(core.path, 'behavior_pack')
    await service.regenerateUuids(core.id, 'behavior_pack', [])
    const deps = async () =>
      (await manifestOf(ext.path, 'behavior_pack'))?.dependencies.map((d) => d.uuid)
    expect(await deps()).toContain(old)

    const second = await uuidOf(core.path, 'behavior_pack')
    await writeFile(
      join(ext.path, 'behavior_pack', 'manifest.json'),
      (await readFile(join(ext.path, 'behavior_pack', 'manifest.json'), 'utf8')).replace(
        old,
        second
      )
    )
    await service.regenerateUuids(core.id, 'behavior_pack', [ext.id])
    const third = await uuidOf(core.path, 'behavior_pack')
    expect(await deps()).toContain(third)
    expect(await deps()).not.toContain(second)
  })

  it('本机还有包使用原 UUID（例如副本）时不改，并说明是哪个包', async () => {
    const { service } = await setup()
    const core = await createProject(service, '核心库')
    const ext = await createProject(service, '扩展')
    const copy = await createProject(service, '副本')
    await service.addPrerequisite(ext.id, core.id)
    const text = await readFile(join(core.path, 'behavior_pack', 'manifest.json'), 'utf8')
    await writeFile(join(copy.path, 'behavior_pack', 'manifest.json'), text)
    const old = await uuidOf(core.path, 'behavior_pack')
    const plan = await service.planUuids(core.id, 'behavior_pack')
    expect(plan).toMatchObject({
      value: {
        others: [],
        kept: [{ id: ext.id, files: ['behavior_pack/manifest.json'] }],
        holders: [{ project: '副本', path: 'behavior_pack' }]
      }
    })
    await service.regenerateUuids(core.id, 'behavior_pack', [ext.id])
    const deps = (await manifestOf(ext.path, 'behavior_pack'))?.dependencies.map((d) => d.uuid)
    expect(deps).toContain(old)
    expect(isOk(plan) && plan.value.uuid).toBe(old)
  })
})

describe('源码 UUID 的变化与推送设置', () => {
  it('增删包时重置推送的 UUID 设置', async () => {
    const { service } = await setup()
    const project = await createProject(service, '增删')
    await service.bind(project.id, '100')
    await service.setBindingUuids(project.id, '100', 'source')
    const added = await service.addPack(project.id, {
      kind: 'behavior',
      name: '扩展',
      folder: 'bp2'
    })
    expect(added).toMatchObject({ value: { uuidsReset: true, bindings: [{ uuids: 'unset' }] } })
    await service.setBindingUuids(project.id, '100', 'source')
    const removed = await service.removePack(project.id, 'bp2')
    expect(removed).toMatchObject({ value: { uuidsReset: true, bindings: [{ uuids: 'unset' }] } })
  })

  it('推送打包时发现在工作台外改过 UUID：重置并拒绝这一次，之后按新的源码推送', async () => {
    const { service } = await setup()
    const project = await createProject(service, '外部修改')
    await service.bind(project.id, '100')
    await service.setBindingUuids(project.id, '100', 'mapped')
    expect((await service.packageForPush(project.id, '100')).kind).toBe('ok')

    const file = join(project.path, 'behavior_pack', 'manifest.json')
    const old = await uuidOf(project.path, 'behavior_pack')
    const fresh = '12345678-1234-4234-8234-123456789abc'
    await writeFile(file, (await readFile(file, 'utf8')).replace(old, fresh))
    expect(await service.packageForPush(project.id, '100')).toMatchObject({
      code: 'push_uuids_reset'
    })
    const marker = await markerOf(project.path)
    expect(marker.bindings[0]).toMatchObject({ componentId: '100' })
    expect(marker.bindings[0]?.uuids).toBeUndefined()
    expect(marker.publish).toEqual({ uuidPerComponent: true, uuidsReset: true })
    expect(await service.get(project.id)).toMatchObject({ value: { uuidsReset: true } })

    expect((await service.packageForPush(project.id, '100')).kind).toBe('ok')
    const again = await markerOf(project.path)
    expect(Object.keys(again.bindings[0]?.uuids ?? {})).toContain(fresh)
    expect(again.publish.sourceUuids).toContain(fresh)
    expect(again.publish.uuidsReset).toBeUndefined()
  })

  it('没有快照（旧项目）时不比较，打包时记下快照', async () => {
    const { service } = await setup()
    const project = await createProject(service, '旧项目')
    await service.bind(project.id, '100')
    expect((await service.packageForPush(project.id, '100')).kind).toBe('ok')
    expect((await markerOf(project.path)).publish.sourceUuids).toHaveLength(4)
  })
})
