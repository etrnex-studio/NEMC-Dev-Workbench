import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { isOk, ok, fail } from '@workbench/shared'
import { readManifest } from '@workbench/workspace-core'
import { appearanceSchema } from '../projects.schema'
import { cleanupTemps, createProject, exists, setup, temp } from '../__fixtures__/service-setup'

afterEach(cleanupTemps)

const manifestOf = async (dir: string, pack: string) =>
  readManifest(await readFile(join(dir, pack, 'manifest.json'), 'utf8'))

const markerOf = async (dir: string) =>
  JSON.parse(await readFile(join(dir, '.mcwb', 'workbench.json'), 'utf8')) as {
    relations: { project: string }[]
    bindings: { componentId: string; uuids?: Record<string, string>; keepUuids?: boolean }[]
    appearance?: { cover?: { source: string } }
  }

describe('前置关系', () => {
  it('添加时记进 .mcwb 并写入 manifest 依赖，移除时一并删掉；不能形成循环', async () => {
    const { service } = await setup()
    const core = await createProject(service, '核心库')
    const ext = await createProject(service, '扩展')
    const coreBp = await manifestOf(core.path, 'behavior_pack')

    const added = await service.addPrerequisite(ext.id, core.id)
    expect(added).toMatchObject({
      kind: 'ok',
      value: { prerequisites: [{ project: core.id, present: true, source: 'workbench' }] }
    })
    expect((await markerOf(ext.path)).relations[0]?.project).toBe(core.id)
    const deps = (await manifestOf(ext.path, 'behavior_pack'))?.dependencies.map((d) => d.uuid)
    expect(deps).toContain(coreBp?.header.uuid)
    expect(isOk(added) && added.value.testWith).toEqual([core.id])

    expect(await service.addPrerequisite(core.id, ext.id)).toMatchObject({
      code: 'relation_cycle'
    })
    expect(await service.addPrerequisite(ext.id, core.id)).toMatchObject({
      code: 'already_related'
    })

    await service.removePrerequisite(ext.id, core.id)
    expect((await markerOf(ext.path)).relations).toEqual([])
    const left = (await manifestOf(ext.path, 'behavior_pack'))?.dependencies.map((d) => d.uuid)
    expect(left).not.toContain(coreBp?.header.uuid)
  })
})

describe('导出与推送打包', () => {
  it('导出到所选位置；格式不符时拒绝', async () => {
    const out = await temp('nw-out-')
    const target = join(out, 'farm.mcaddon')
    const { service } = await setup(undefined, { chooseSave: async () => ok(target) })
    const project = await createProject(service, '农场')
    const done = await service.exportProject(project.id, 'mcaddon')
    expect(done).toMatchObject({ kind: 'ok', value: { path: target } })
    expect((await stat(target)).size).toBeGreaterThan(100)
    expect(await service.exportProject(project.id, 'mcworld')).toMatchObject({
      code: 'bad_format'
    })
  })

  it('新建组件：第一个组件沿用源码 UUID，关联时写入；之后的组件生成自己的一套', async () => {
    const { service } = await setup()
    const project = await createProject(service, '多版本')
    const first = await service.packageForPush(project.id, null)
    expect(first).toMatchObject({ kind: 'ok' })
    if (!isOk(first)) return
    expect(await exists(first.value.file)).toBe(true)
    await service.bind(project.id, '100', first.value.planId)
    expect((await markerOf(project.path)).bindings[0]).toMatchObject({ keepUuids: true })

    const second = await service.packageForPush(project.id, null)
    if (!isOk(second)) return
    await service.bind(project.id, '200', second.value.planId)
    const binding = (await markerOf(project.path)).bindings[1]
    expect(Object.keys(binding?.uuids ?? {})).toHaveLength(4)

    // 再次推送同一个组件时沿用已有的改写表
    await service.packageForPush(project.id, '200')
    expect((await markerOf(project.path)).bindings[1]?.uuids).toEqual(binding?.uuids)
  })

  it('切换账号后：不能推送原账号关联的组件，打包时的设置也不能关联到新账号', async () => {
    let platformKey = 'a'.repeat(64)
    const { service } = await setup(undefined, {
      identity: async () => ({ platformKey, name: '像素工坊' })
    })
    const project = await createProject(service, '换号')
    await service.bind(project.id, '100')
    const planned = await service.packageForPush(project.id, null)
    expect(planned.kind).toBe('ok')
    if (!isOk(planned)) return

    platformKey = 'b'.repeat(64)
    expect(await service.packageForPush(project.id, '100')).toMatchObject({
      code: 'binding_not_mine'
    })
    expect(await service.bind(project.id, '200', planned.value.planId)).toMatchObject({
      code: 'plan_account_changed'
    })
    expect((await markerOf(project.path)).bindings).toHaveLength(1)
  })
})

describe('封面与背景', () => {
  it('渐变、选择文件与恢复默认', async () => {
    const image = join(await temp('nw-img-'), 'a.png')
    await writeFile(image, new Uint8Array([0x89, 0x50, 0x4e, 0x47]))
    const { service } = await setup(undefined, { chooseFile: async () => ok(image) })
    const project = await createProject(service, '封面')
    const gradient = await service.appearance(project.id, {
      target: 'cover',
      source: 'gradient',
      preset: 3
    })
    expect(gradient).toMatchObject({
      kind: 'ok',
      value: { coverPreset: 3, iconUrl: '', appearance: { cover: 'gradient' } }
    })
    await service.appearance(project.id, { target: 'background', source: 'file' })
    expect(await exists(join(project.path, '.mcwb', 'images', 'background.jpg'))).toBe(true)
    await service.appearance(project.id, { target: 'background', source: 'default' })
    expect(await exists(join(project.path, '.mcwb', 'images', 'background.jpg'))).toBe(false)
    const reset = await service.appearance(project.id, { target: 'cover', source: 'default' })
    expect(isOk(reset) && reset.value.appearance).toMatchObject({
      cover: 'auto',
      background: 'cover'
    })
  })

  it('从关联平台组件轮播图、推广图与视频封面设置背景，拒绝未关联组件与非法槽位', async () => {
    const calls: [string, unknown][] = []
    const { service } = await setup(undefined, {
      platform: {
        download: async () => fail('invalid', 'demo'),
        componentImage: async (componentId, target) => {
          calls.push([componentId, target])
          return ok(new Uint8Array([0xff, 0xd8, 0xff]))
        },
        componentImages: async () => fail('invalid', 'demo')
      }
    })
    const project = await createProject(service, '轮播背景')
    expect(
      await service.appearance(project.id, {
        target: 'background',
        source: 'platform',
        componentId: '100',
        image: { kind: 'slot', slotId: 1002 }
      })
    ).toMatchObject({ code: 'not_bound' })

    await service.bind(project.id, '100')
    const picked = await service.appearance(project.id, {
      target: 'background',
      source: 'platform',
      componentId: '100',
      image: { kind: 'slot', slotId: 1002 }
    })
    expect(picked).toMatchObject({ kind: 'ok', value: { appearance: { background: 'image' } } })
    expect(await exists(join(project.path, '.mcwb', 'images', 'background.jpg'))).toBe(true)

    await service.appearance(project.id, {
      target: 'background',
      source: 'platform',
      componentId: '100',
      image: { kind: 'banner' }
    })
    await service.appearance(project.id, {
      target: 'background',
      source: 'platform',
      componentId: '100',
      image: { kind: 'video-cover', index: 0 }
    })
    await service.appearance(project.id, {
      target: 'background',
      source: 'platform',
      componentId: '100'
    })
    expect(calls).toEqual([
      ['100', { kind: 'slot', slotId: 1002 }],
      ['100', { kind: 'banner' }],
      ['100', { kind: 'video-cover', index: 0 }],
      ['100', 'first-carousel']
    ])

    expect(
      appearanceSchema.safeParse({
        id: project.id,
        change: {
          target: 'background',
          source: 'platform',
          componentId: '100',
          image: { kind: 'banner' }
        }
      }).success
    ).toBe(true)
    expect(
      appearanceSchema.safeParse({
        id: project.id,
        change: {
          target: 'background',
          source: 'platform',
          componentId: '100',
          image: { kind: 'video-cover', index: 0 }
        }
      }).success
    ).toBe(true)
    expect(
      appearanceSchema.safeParse({
        id: project.id,
        change: {
          target: 'background',
          source: 'platform',
          componentId: '100',
          image: { kind: 'slot', slotId: 7 }
        }
      }).success
    ).toBe(false)
  })
})
