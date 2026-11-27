import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { isOk } from '@workbench/shared'
import { readManifest } from '@workbench/workspace-core'
import { cleanupTemps, createProject, setup } from '../__fixtures__/service-setup'

afterEach(cleanupTemps)

const manifestOf = async (dir: string, pack: string) =>
  readManifest(await readFile(join(dir, pack, 'manifest.json'), 'utf8'))

describe('项目信息', () => {
  it('改名称、简介与标签；改名同步到索引，不移动目录', async () => {
    const { service } = await setup()
    const project = await createProject(service, '旧名')
    const next = await service.updateInfo(project.id, {
      name: '  新名  ',
      description: '简介',
      tags: ['RPG', ' rpg ', '', '生存']
    })
    expect(next).toMatchObject({
      kind: 'ok',
      value: { name: '新名', description: '简介', tags: ['RPG', '生存'], path: project.path }
    })
    const overview = await service.overview()
    expect(isOk(overview) && overview.value.projects[0]?.name).toBe('新名')
    expect(await service.updateInfo(project.id, { name: '   ' })).toMatchObject({
      code: 'name_required'
    })
  })

  it('同一项目同时发起的修改依次执行，不会互相覆盖', async () => {
    const { service } = await setup()
    const project = await createProject(service, '并发')
    await Promise.all([
      service.updateInfo(project.id, { description: '简介' }),
      service.updateInfo(project.id, { tags: ['RPG'] })
    ])
    const marker = JSON.parse(
      await readFile(join(project.path, '.mcwb', 'workbench.json'), 'utf8')
    ) as { description: string; tags: string[] }
    expect(marker).toMatchObject({ description: '简介', tags: ['RPG'] })
  })

  it('类型只能在同一类内切换，并同步到索引', async () => {
    const { service } = await setup()
    const project = await createProject(service, '类型')
    expect(await service.updateInfo(project.id, { type: 'texture' })).toMatchObject({
      kind: 'ok',
      value: { type: 'texture' }
    })
    const overview = await service.overview()
    expect(isOk(overview) && overview.value.projects[0]?.type).toBe('texture')
    expect(await service.updateInfo(project.id, { type: 'lobby' })).toMatchObject({
      code: 'type_family'
    })
  })
})

describe('重新识别包', () => {
  it('登记后新加的包追加到包列表，删掉的包移除', async () => {
    const { service } = await setup()
    const project = await createProject(service, '多包')
    const second = join(project.path, 'behavior_pack_extra')
    await mkdir(second, { recursive: true })
    const bp = await readFile(join(project.path, 'behavior_pack', 'manifest.json'), 'utf8')
    await writeFile(join(second, 'manifest.json'), bp.replaceAll(/[0-9a-f]{8}-/g, 'eeeeeeee-'))
    await rm(join(project.path, 'resource_pack'), { recursive: true })
    const next = await service.rescanPacks(project.id)
    expect(isOk(next) && next.value.packs.map((p) => p.path)).toEqual([
      'behavior_pack',
      'behavior_pack_extra'
    ])
  })
})

describe('包的名称、描述与版本', () => {
  it('版本对所有包一起改，名称与描述按包改', async () => {
    const { service } = await setup()
    const project = await createProject(service, '包')
    const result = await service.updatePacks(project.id, {
      version: '1.4.2',
      packs: [{ path: 'behavior_pack', name: '行为', description: '说明', minEngine: '1.20.0' }]
    })
    expect(result.kind).toBe('ok')
    const bp = await manifestOf(project.path, 'behavior_pack')
    const rp = await manifestOf(project.path, 'resource_pack')
    expect(bp?.header).toMatchObject({
      name: '行为',
      description: '说明',
      version: [1, 4, 2],
      minEngineVersion: [1, 20, 0]
    })
    expect(bp?.modules.every((m) => m.version.join('.') === '1.4.2')).toBe(true)
    expect(rp?.header.version).toEqual([1, 4, 2])
  })

  it('不认识的包或无法解析的 manifest 时一个都不改', async () => {
    const { service } = await setup()
    const project = await createProject(service, '坏包')
    expect(await service.updatePacks(project.id, { packs: [{ path: 'nope' }] })).toMatchObject({
      code: 'unknown_pack'
    })
    await writeFile(join(project.path, 'resource_pack', 'manifest.json'), '{ broken')
    expect(await service.updatePacks(project.id, { version: '2.0.0' })).toMatchObject({
      code: 'manifest_unreadable',
      params: { path: 'resource_pack' }
    })
    expect((await manifestOf(project.path, 'behavior_pack'))?.header.version).not.toEqual([2, 0, 0])
  })
})

describe('Git 远程', () => {
  it('不是仓库时拒绝；地址只能是 https 或 ssh，且不能带密码', async () => {
    const { service, repo } = await setup()
    const project = await createProject(service, '远程')
    expect(await service.setRemote(project.id, 'https://github.com/a/b.git')).toMatchObject({
      code: 'not_repo'
    })
    await service.gitInit(project.id)
    for (const bad of [
      'file:///C:/repo',
      'ext::sh -c touch% /tmp/x',
      'https://user:secret@github.com/a/b.git',
      '-uhttps://github.com/a/b',
      'C:\repo',
      'http://example.com/a.git'
    ]) {
      expect(await service.setRemote(project.id, bad), bad).toMatchObject({ code: 'bad_remote' })
    }
    for (const good of [
      'https://github.com/a/b.git',
      'git@github.com:owner/repo.git',
      'ssh://git@example.com:2222/team/repo.git'
    ]) {
      expect((await service.setRemote(project.id, good)).kind, good).toBe('ok')
    }
    await service.setRemote(project.id, null)
    expect(repo.calls.filter((c) => c.startsWith('remote'))).toEqual([
      'remote:https://github.com/a/b.git',
      'remote:git@github.com:owner/repo.git',
      'remote:ssh://git@example.com:2222/team/repo.git',
      'remote-remove'
    ])
  })
})
