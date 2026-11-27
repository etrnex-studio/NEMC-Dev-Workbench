import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { fail, ok, type Result } from '@workbench/shared'
import { createLibraryService, suggestLibraryPath } from './library.service'

const temps: string[] = []
const temp = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nw-library-'))
  temps.push(dir)
  return dir
}
afterEach(async () => {
  for (const dir of temps.splice(0)) await rm(dir, { recursive: true, force: true })
})

function service(chosen: Result<string>, initial: string | null = null) {
  let libraryPath = initial
  return createLibraryService({
    host: { platform: process.platform, env: process.env },
    execPath: process.execPath,
    settings: {
      get: async () => ({ libraryPath }),
      update: async (patch) => void (libraryPath = patch.libraryPath)
    },
    chooseDir: async () => chosen,
    openPath: async () => {}
  })
}

describe('资源库位置建议', () => {
  it('Windows：装在非系统盘时用安装盘根目录，否则用用户目录', () => {
    const env = { SystemDrive: 'C:', USERPROFILE: 'C:\\Users\\steve' }
    expect(
      suggestLibraryPath({ platform: 'win32', env }, 'D:\\Apps\\NEMC\\NEMC Workbench.exe')
    ).toBe('D:\\NEMC Workbench Library')
    expect(suggestLibraryPath({ platform: 'win32', env }, 'C:\\Program Files\\x.exe')).toBe(
      'C:\\Users\\steve\\NEMC Workbench Library'
    )
  })

  it('macOS 与 Linux 用用户目录', () => {
    expect(suggestLibraryPath({ platform: 'linux', env: { HOME: '/home/s' } }, '/opt/x')).toBe(
      '/home/s/NEMC Workbench Library'
    )
  })
})

describe('资源库', () => {
  it('选择空文件夹后建立目录结构与清单，并保存位置', async () => {
    const root = await temp()
    const library = service(ok(root))
    expect((await library.status()).configured).toBe(false)
    const chosen = await library.choose()
    expect(chosen).toMatchObject({
      kind: 'ok',
      value: { configured: true, path: root, exists: true }
    })
    expect((await readdir(root)).sort()).toEqual(
      ['builds', 'cache', 'index', 'library.json', 'logs', 'projects', 'testing', 'tmp'].sort()
    )
    const paths = await library.paths()
    expect(paths).toMatchObject({ kind: 'ok', value: { root, projects: join(root, 'projects') } })
  })

  it('拒绝不是资源库的非空文件夹；取消对话框时不改设置', async () => {
    const root = await temp()
    await writeFile(join(root, 'notes.txt'), 'x')
    const library = service(ok(root))
    expect(await library.choose()).toMatchObject({ code: 'library_not_empty' })
    expect((await library.status()).configured).toBe(false)
    const cancelled = service(fail('invalid', '已取消', { code: 'cancelled' }))
    expect(await cancelled.choose()).toMatchObject({ code: 'cancelled' })
    expect(await cancelled.paths()).toMatchObject({ code: 'library_unset' })
  })

  it('已有的资源库可以再次选择；目录被删除后按原位置重建', async () => {
    const root = await temp()
    await service(ok(root)).choose()
    expect(await service(ok(root)).choose()).toMatchObject({ kind: 'ok' })
    await rm(root, { recursive: true, force: true })
    const library = service(ok(root), root)
    expect((await library.status()).exists).toBe(false)
    expect(await library.paths()).toMatchObject({ kind: 'ok' })
    expect((await library.status()).exists).toBe(true)
  })
})
