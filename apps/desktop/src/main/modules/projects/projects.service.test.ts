import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fail, isOk, ok } from '@workbench/shared'
import { makeZip } from '../../infra/__fixtures__/zip'
import {
  cleanupTemps,
  exists,
  manifest,
  readdirSafe,
  setup,
  temp,
  trackTemp
} from './__fixtures__/service-setup'
import { createProjectsService } from './projects.service'

afterEach(cleanupTemps)

describe('项目：新建与登记', () => {
  it('从模板新建：文件移入资源库、写标记、初始化仓库并登记', async () => {
    const { root, repo, service } = await setup()
    const input = {
      name: '星露农场',
      description: '',
      type: 'addon' as const,
      namespace: 'farm',
      includeBehavior: true,
      includeResource: true,
      initGit: true,
      world: null
    }
    const created = await service.create(input)
    expect(created).toMatchObject({
      kind: 'ok',
      value: { name: '星露农场', health: 'ok', location: 'library', packCount: 2 }
    })
    if (!isOk(created)) return
    expect(await exists(join(created.value.path, 'behavior_pack', 'manifest.json'))).toBe(true)
    expect(created.value.path.startsWith(join(root, 'projects'))).toBe(true)
    expect(repo.calls).toEqual(['init', 'commit'])
    const overview = await service.overview()
    expect(overview).toMatchObject({ kind: 'ok', value: { projects: [{ id: created.value.id }] } })
  })

  it('原位置登记：只写标记；标记丢失、目录移走时能检测到并修复', async () => {
    const external = await temp('nw-ext-')
    await mkdir(join(external, 'bp'))
    await writeFile(join(external, 'bp', 'manifest.json'), manifest('data'))
    const { service } = await setup(() => ok(external))
    const plan = await service.planRegister()
    expect(plan).toMatchObject({ kind: 'ok', value: { type: 'addon', alreadyProject: false } })
    if (!isOk(plan)) return
    const card = await service.register({
      planId: plan.value.planId,
      name: '已有项目',
      initGit: false,
      type: null
    })
    expect(card).toMatchObject({ kind: 'ok', value: { location: 'external', health: 'ok' } })
    if (!isOk(card)) return
    expect(JSON.parse(await readFile(join(external, '.mcwb', 'workbench.json'), 'utf8')).id).toBe(
      card.value.id
    )

    await rm(join(external, '.mcwb', 'workbench.json'))
    const lost = await service.overview()
    expect(isOk(lost) && lost.value.projects[0]?.health).toBe('missing_marker')
    expect(await service.repair(card.value.id)).toMatchObject({ kind: 'ok' })
    expect(await exists(join(external, '.mcwb', 'workbench.json'))).toBe(true)

    await rename(external, `${external}-moved`)
    trackTemp(`${external}-moved`)
    const moved = await service.overview()
    expect(isOk(moved) && moved.value.projects[0]?.health).toBe('missing_dir')
  })
})

describe('项目：MC Studio 导入与平台绑定', () => {
  it('导入作品：跳过官方编辑器文件，写标记；关联组件记录当前账号', async () => {
    const mcs = await temp('nw-mcs-')
    const work = join(mcs, 'work', 'acct', 'Cpp', 'AddOn', 'abc')
    await mkdir(join(work, 'behavior_pack'), { recursive: true })
    await mkdir(join(work, '.mcs'), { recursive: true })
    await writeFile(join(work, 'behavior_pack', 'manifest.json'), manifest('data'))
    await writeFile(join(work, 'studio.json'), '{"Account":"x"}')
    await writeFile(join(work, '.mcs', 'editorSave.json'), '{}')
    await writeFile(
      join(work, 'work.mcscfg'),
      JSON.stringify({ UID: 'abc', Name: '机械动力', Type: 7, Language: 0 })
    )
    const { deps } = await setup(() => ok(mcs))
    const service = createProjectsService({
      ...deps,
      locateMcStudio: async () => ({ downloadPath: mcs, source: 'registry', installPath: null })
    })
    const scan = await service.scanMcStudio(false)
    expect(scan).toMatchObject({
      kind: 'ok',
      value: { works: [{ name: '机械动力', type: 'addon' }] }
    })
    if (!isOk(scan)) return
    const result = await service.importMcStudio({
      keys: [scan.value.works[0]!.key],
      initGit: false
    })
    expect(result).toMatchObject({ kind: 'ok', value: { failed: [] } })
    if (!isOk(result)) return
    const project = result.value.imported[0]!
    expect(await exists(join(project.path, 'behavior_pack', 'manifest.json'))).toBe(true)
    expect(await exists(join(project.path, 'studio.json'))).toBe(false)
    expect(await exists(join(project.path, '.mcs'))).toBe(false)
    expect(await exists(join(project.path, 'work.mcscfg'))).toBe(false)

    const bound = await service.bind(project.id, '123456')
    expect(bound).toMatchObject({
      kind: 'ok',
      value: { bindings: [{ componentId: '123456', mine: true }] }
    })
    expect(await service.bind(project.id, '123456')).toMatchObject({ code: 'already_bound' })
    expect(await service.unbind(project.id, '123456')).toMatchObject({
      kind: 'ok',
      value: { bindings: [] }
    })
  })
})

describe('项目：压缩包导入与从平台组件创建', () => {
  const bp = (uuid: string) =>
    JSON.stringify({
      format_version: 2,
      header: { name: 'BP', uuid, version: [1, 0, 0] },
      modules: [{ type: 'data', uuid: `${uuid.slice(0, -1)}f`, version: [1, 0, 0] }]
    })
  const rp = (uuid: string) =>
    JSON.stringify({
      format_version: 2,
      header: { name: 'RP', uuid, version: [1, 0, 0] },
      modules: [{ type: 'resources', uuid: `${uuid.slice(0, -1)}f`, version: [1, 0, 0] }]
    })

  it('.mcaddon 中的 .mcpack 逐个解压，识别后移入资源库；临时目录不留下', async () => {
    const addon = join(await temp('nw-src-'), 'a.mcaddon')
    const { root, service } = await setup(undefined, { chooseFile: async () => ok(addon) })
    const inner = makeZip([
      { name: 'manifest.json', data: rp('33333333-3333-4333-8333-333333333333') }
    ])
    await writeFile(
      addon,
      makeZip([
        { name: 'MyAddon/BP/manifest.json', data: bp('44444444-4444-4444-8444-444444444444') },
        { name: 'MyAddon/res.mcpack', data: inner }
      ])
    )
    const plan = await service.planArchive(null)
    expect(plan).toMatchObject({ kind: 'ok', value: { type: 'addon', componentId: null } })
    if (!isOk(plan)) return
    expect(plan.value.packs.map((p) => p.kind).sort()).toEqual(['behavior', 'resource'])
    const card = await service.importArchive({
      planId: plan.value.planId,
      name: '压缩包项目',
      initGit: true,
      type: null
    })
    expect(card).toMatchObject({
      kind: 'ok',
      value: { name: '压缩包项目', health: 'ok', packCount: 2 }
    })
    expect((await readdirSafe(join(root, 'tmp'))).length).toBe(0)
  })

  it('压缩包里已有工作台标记时沿用其 ID；本机已登记同一 ID 时换新 ID', async () => {
    const id = '01JD7Q2V9K6Q3W8Y5N4M2R1T0S'
    const zip = join(await temp('nw-src-'), 'p.zip')
    const marker = JSON.stringify({
      version: 1,
      id,
      name: '带标记',
      description: '',
      type: 'addon',
      packs: [{ path: 'BP', kind: 'behavior' }],
      tags: [],
      createdWith: { method: 'template', workbench: '0.1.0' }
    })
    await writeFile(
      zip,
      makeZip([
        { name: '.mcwb/workbench.json', data: marker },
        { name: 'BP/manifest.json', data: bp('66666666-6666-4666-8666-666666666666') }
      ])
    )
    const { service } = await setup(undefined, { chooseFile: async () => ok(zip) })
    const ids: string[] = []
    for (const name of ['第一份', '第二份']) {
      const plan = await service.planArchive(null)
      if (!isOk(plan)) throw new Error(plan.message)
      const card = await service.importArchive({
        planId: plan.value.planId,
        name,
        initGit: false,
        type: null
      })
      if (!isOk(card)) throw new Error(card.message)
      ids.push(card.value.id)
    }
    expect(ids[0]).toBe(id)
    expect(ids[1]).not.toBe(id)
  })

  it('从平台组件创建：下载后识别，导入时自动关联该组件并默认保存图标与首张轮播图', async () => {
    const requested: Record<string, unknown>[] = []
    const { service } = await setup(undefined, {
      platform: {
        download: async (_id: string, dest: string) => {
          await writeFile(
            dest,
            makeZip([{ name: 'manifest.json', data: bp('55555555-5555-4555-8555-555555555555') }])
          )
          return ok({ fileName: 'r101.zip' })
        },
        componentImage: async () => ok(new Uint8Array([0x89, 0x50, 0x4e, 0x47])),
        componentImages: async (_id, targets) => {
          requested.push(targets)
          return ok(
            Object.fromEntries(
              Object.keys(targets).map((k) => [k, ok(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))])
            ) as Record<keyof typeof targets, ReturnType<typeof ok<Uint8Array>>>
          )
        }
      }
    })
    const plan = await service.platformFetch('100000000108')
    expect(plan).toMatchObject({
      kind: 'ok',
      value: { componentId: '100000000108', fileName: 'r101.zip' }
    })
    if (!isOk(plan)) return
    const card = await service.importArchive({
      planId: plan.value.planId,
      name: '平台组件',
      initGit: false,
      type: null
    })
    expect(requested).toEqual([{ cover: 'icon', background: 'first-carousel' }])
    expect(card).toMatchObject({
      kind: 'ok',
      value: {
        componentIds: ['100000000108'],
        bindingCount: 1,
        appearance: { cover: 'image', background: 'image' }
      }
    })
    if (isOk(card)) {
      expect(await exists(join(card.value.path, '.mcwb', 'images', 'cover.png'))).toBe(true)
      expect(await exists(join(card.value.path, '.mcwb', 'images', 'background.jpg'))).toBe(true)
    }
  })

  it('从平台组件创建：缺少图标时仍保存首张轮播图作为背景', async () => {
    const { service } = await setup(undefined, {
      platform: {
        download: async (_id: string, dest: string) => {
          await writeFile(
            dest,
            makeZip([{ name: 'manifest.json', data: bp('66666666-6666-4666-8666-666666666666') }])
          )
          return ok({ fileName: 'r102.zip' })
        },
        componentImage: async () => fail('invalid', '无图标', { code: 'no_icon' }),
        componentImages: async (_id, targets) =>
          ok(
            Object.fromEntries(
              Object.keys(targets).map((k) => [
                k,
                k === 'background'
                  ? ok(new Uint8Array([0xff, 0xd8, 0xff]))
                  : fail('invalid', '无图标', { code: 'no_icon' })
              ])
            ) as never
          )
      }
    })
    const plan = await service.platformFetch('100000000109')
    if (!isOk(plan)) throw new Error(plan.message)
    const card = await service.importArchive({
      planId: plan.value.planId,
      name: '仅轮播图组件',
      initGit: false,
      type: null
    })
    expect(card).toMatchObject({
      kind: 'ok',
      value: { appearance: { cover: 'auto', background: 'image' } }
    })
  })

  it('单包压缩包保留原包文件夹名不铺平，嵌套 .mcpack 带内层目录也能完整识别多包', async () => {
    const singleZip = join(await temp('nw-src-'), 'single.zip')
    await writeFile(
      singleZip,
      makeZip([
        { name: 'custom_rp/manifest.json', data: rp('11111111-1111-4111-8111-111111111111') },
        { name: 'custom_rp/textures/a.png', data: 'png' }
      ])
    )
    const { service } = await setup(undefined, { chooseFile: async () => ok(singleZip) })
    const singlePlan = await service.planArchive(null)
    expect(singlePlan).toMatchObject({
      kind: 'ok',
      value: { type: 'texture', hasWorld: false }
    })
    if (!isOk(singlePlan)) return
    expect(singlePlan.value.packs.map((p) => p.path)).toEqual(['custom_rp'])
    const singleCard = await service.importArchive({
      planId: singlePlan.value.planId,
      name: '单资源包',
      initGit: false,
      type: null
    })
    if (!isOk(singleCard)) throw new Error(singleCard.message)
    expect(await exists(join(singleCard.value.path, 'custom_rp', 'manifest.json'))).toBe(true)

    const nestedAddon = join(await temp('nw-src-'), 'multi.mcaddon')
    const wrappedPack = makeZip([
      { name: 'inner_rp/manifest.json', data: rp('22222222-2222-4222-8222-222222222222') }
    ])
    await writeFile(
      nestedAddon,
      makeZip([
        { name: 'README.md', data: '# Multi' },
        { name: 'packs/core_bp/manifest.json', data: bp('33333333-3333-4333-8333-333333333334') },
        { name: 'packs/res_bundle.mcpack', data: wrappedPack }
      ])
    )
    const multi = await setup(undefined, { chooseFile: async () => ok(nestedAddon) })
    const multiPlan = await multi.service.planArchive(null)
    expect(multiPlan).toMatchObject({ kind: 'ok', value: { type: 'addon' } })
    if (!isOk(multiPlan)) return
    expect(multiPlan.value.packs.map((p) => p.path).sort()).toEqual([
      'packs/core_bp',
      'packs/res_bundle/inner_rp'
    ])
  })

  it('标准单世界存档包导入保留世界与多包结构；登记已有文件夹直接支持 MC Studio 多包作品目录', async () => {
    const worldZip = join(await temp('nw-src-'), 'lobby.zip')
    await writeFile(
      worldZip,
      makeZip([
        { name: 'world/level.dat', data: 'lvl' },
        { name: 'world/db/CURRENT', data: 'db' },
        { name: 'world/levelname.txt', data: '示例联机大厅' },
        {
          name: 'world/behavior_packs/bp_main/manifest.json',
          data: bp('77777777-7777-4777-8777-777777777771')
        },
        {
          name: 'world/behavior_packs/bp_extra/manifest.json',
          data: bp('77777777-7777-4777-8777-777777777772')
        },
        {
          name: 'world/resource_packs/rp_main/manifest.json',
          data: rp('77777777-7777-4777-8777-777777777773')
        }
      ])
    )
    const { service } = await setup(undefined, { chooseFile: async () => ok(worldZip) })
    const plan = await service.planArchive(null)
    expect(plan).toMatchObject({
      kind: 'ok',
      value: { type: 'map', hasWorld: true, worldName: '示例联机大厅' }
    })
    if (!isOk(plan)) return
    expect(plan.value.packs).toHaveLength(3)
    const card = await service.importArchive({
      planId: plan.value.planId,
      name: '示例大厅',
      initGit: false,
      type: 'lobby'
    })
    if (!isOk(card)) throw new Error(card.message)
    const marker = JSON.parse(
      await readFile(join(card.value.path, '.mcwb', 'workbench.json'), 'utf8')
    ) as { type: string; world?: string; packs: { path: string }[] }
    expect(marker.type).toBe('lobby')
    expect(marker.world).toBeUndefined()
    expect(marker.packs.map((p) => p.path).sort()).toEqual([
      'behavior_packs/bp_extra',
      'behavior_packs/bp_main',
      'resource_packs/rp_main'
    ])

    // 登记已有文件夹直接支持含 work.mcscfg 的 MC Studio 多包作品目录
    const mcsDir = await temp('nw-ext-mcs-')
    await mkdir(join(mcsDir, 'bp_main'), { recursive: true })
    await mkdir(join(mcsDir, 'bp_extra'), { recursive: true })
    await mkdir(join(mcsDir, 'rp_main'), { recursive: true })
    await writeFile(
      join(mcsDir, 'work.mcscfg'),
      JSON.stringify({ UID: 'uid-999', Name: '示例多包', Type: 7, Language: 0 })
    )
    await writeFile(
      join(mcsDir, 'bp_main', 'manifest.json'),
      bp('88888888-8888-4888-8888-888888888881')
    )
    await writeFile(
      join(mcsDir, 'bp_extra', 'manifest.json'),
      bp('88888888-8888-4888-8888-888888888882')
    )
    await writeFile(
      join(mcsDir, 'rp_main', 'manifest.json'),
      rp('88888888-8888-4888-8888-888888888883')
    )
    const reg = await setup(() => ok(mcsDir))
    const regPlan = await reg.service.planRegister()
    expect(regPlan).toMatchObject({
      kind: 'ok',
      value: { name: '示例多包', type: 'addon', hasWorld: false }
    })
    if (!isOk(regPlan)) return
    expect(regPlan.value.packs).toHaveLength(3)
    const regCard = await reg.service.register({
      planId: regPlan.value.planId,
      name: regPlan.value.name,
      initGit: false,
      type: regPlan.value.type
    })
    if (!isOk(regCard)) throw new Error(regCard.message)
    const regMarker = JSON.parse(
      await readFile(join(mcsDir, '.mcwb', 'workbench.json'), 'utf8')
    ) as { createdWith: { method: string; source?: string }; packs: { path: string }[] }
    expect(regMarker.createdWith).toMatchObject({ method: 'mcstudio', source: 'mcstudio:uid-999' })
    expect(regMarker.packs).toHaveLength(3)
  })
})

describe('项目：删除与开发测试占用保护', () => {
  it('有开发测试运行时默认拒绝删除，传 stopRunning 时先停止测试再移入回收站', async () => {
    let running = true
    const stopForProject = vi.fn(async () => {
      running = false
      return ok(null)
    })
    const trash = vi.fn(async () => ok(null))
    const { service } = await setup(undefined, {
      trash,
      testing: { hasRunning: () => running, stopForProject }
    })
    const created = await service.create({
      name: '运行中项目',
      description: '',
      type: 'addon',
      namespace: 'running_proj',
      includeBehavior: true,
      includeResource: false,
      initGit: false,
      world: null
    })
    if (!isOk(created)) throw new Error(created.message)

    const blocked = await service.delete(created.value.id, '运行中项目')
    expect(blocked).toMatchObject({ kind: 'invalid', code: 'project_running' })
    expect(trash).not.toHaveBeenCalled()
    expect(stopForProject).not.toHaveBeenCalled()

    const stoppedAndDeleted = await service.delete(created.value.id, '运行中项目', true)
    expect(stoppedAndDeleted).toEqual(ok(null))
    expect(stopForProject).toHaveBeenCalledWith(created.value.id)
    expect(trash).toHaveBeenCalledOnce()
  })

  it('移到回收站失败时返回 trash_failed 且保留项目登记', async () => {
    const { service } = await setup(undefined, {
      trash: async () => fail('invalid', '文件被占用', { code: 'trash_failed' })
    })
    const created = await service.create({
      name: '占用项目',
      description: '',
      type: 'addon',
      namespace: 'locked_proj',
      includeBehavior: true,
      includeResource: false,
      initGit: false,
      world: null
    })
    if (!isOk(created)) throw new Error(created.message)

    const deleted = await service.delete(created.value.id, '占用项目')
    expect(deleted).toMatchObject({ kind: 'invalid', code: 'trash_failed' })
    const overview = await service.overview()
    expect(isOk(overview) && overview.value.projects.some((p) => p.id === created.value.id)).toBe(
      true
    )
  })

  it('项目增改删均触发 publishChanged；overview/get 优先调用本地 github.signedIn 不触发 token 刷新', async () => {
    const publishChanged = vi.fn()
    const token = vi.fn(async () => 'should-not-call')
    const signedIn = vi.fn(async () => true)
    const { service } = await setup(undefined, {
      publishChanged,
      github: { token, signedIn, createRepo: vi.fn() }
    })

    const created = await service.create({
      name: '事件项目',
      description: '',
      type: 'addon',
      namespace: 'evt_proj',
      includeBehavior: true,
      includeResource: false,
      initGit: false,
      world: null
    })
    if (!isOk(created)) throw new Error(created.message)
    expect(publishChanged).toHaveBeenLastCalledWith({ projectId: created.value.id })

    const overview = await service.overview()
    expect(overview).toMatchObject({ kind: 'ok', value: { githubSignedIn: true } })
    const detail = await service.get(created.value.id)
    expect(detail.kind).toBe('ok')
    expect(signedIn).toHaveBeenCalledTimes(2)
    expect(token).not.toHaveBeenCalled()

    await service.updateInfo(created.value.id, {
      name: '事件项目改名',
      description: 'desc',
      tags: [],
      type: 'addon'
    })
    expect(publishChanged).toHaveBeenCalledTimes(2)

    await service.remove(created.value.id)
    expect(publishChanged).toHaveBeenCalledTimes(3)
    expect(publishChanged).toHaveBeenLastCalledWith({ projectId: created.value.id })
  })
})
