import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { makeTree, writeTree, type TempTree } from '../__fixtures__/temp-tree'
import { createNodeFileSystem } from '../project/node-file-system'
import { scanWorks } from './scan'

const fs = createNodeFileSystem()
let tree: TempTree | null = null

const cfg = (fields: Record<string, unknown>): string =>
  JSON.stringify({ Language: 0, Type: 7, ...fields })

afterEach(async () => {
  await tree?.cleanup()
  tree = null
})

describe('scanWorks', () => {
  it('找到任意深度的作品，命中后不再进入其子目录', async () => {
    tree = await makeTree({
      'work/acc/Cpp/AddOn/u1/work.mcscfg': cfg({ UID: 'u1', Name: '外层' }),
      'work/acc/Cpp/AddOn/u1/inner/work.mcscfg': cfg({ UID: 'inner' }),
      'elsewhere/u2/work.mcscfg': cfg({ UID: 'u2', Type: 1 }),
      'node_modules/x/work.mcscfg': cfg({ UID: 'skipped' }),
      '.git/y/work.mcscfg': cfg({ UID: 'skipped' }),
      'broken/work.mcscfg': '{'
    })
    const works = await scanWorks(tree.root, fs)
    expect(works.map((w) => w.config.uid).sort()).toEqual(['u1', 'u2'])
    const u1 = works.find((w) => w.config.uid === 'u1')
    expect(u1).toMatchObject({
      configDir: join(tree.root, 'work', 'acc', 'Cpp', 'AddOn', 'u1'),
      mapped: { type: 'addon' },
      unsavedChanges: false,
      customDirMissing: false
    })
    expect(u1?.contentDir).toBe(u1?.configDir)
  })

  it('根目录本身是作品时直接返回', async () => {
    tree = await makeTree({ 'work.mcscfg': cfg({ UID: 'root' }), 'sub/work.mcscfg': cfg({}) })
    const works = await scanWorks(tree.root, fs)
    expect(works.map((w) => w.config.uid)).toEqual(['root'])
  })

  it('CustomWorkDir 存在时作为内容目录，并在其中检查未保存标记', async () => {
    tree = await makeTree({ 'content/.unSaveMark': '', 'content/behavior_pack/': '' })
    const content = join(tree.root, 'content')
    await writeTree(tree.root, { 'cfg/w/work.mcscfg': cfg({ UID: 'c', CustomWorkDir: content }) })
    const [work] = await scanWorks(join(tree.root, 'cfg'), fs)
    expect(work).toMatchObject({
      configDir: join(tree.root, 'cfg', 'w'),
      contentDir: content,
      unsavedChanges: true,
      customDirMissing: false
    })
  })

  it('CustomWorkDir 不存在时退回配置目录并标记', async () => {
    tree = await makeTree({})
    const missing = join(tree.root, 'gone')
    await writeTree(tree.root, {
      'w/work.mcscfg': cfg({ CustomWorkDir: missing }),
      'w/.unSaveMark': ''
    })
    const [work] = await scanWorks(tree.root, fs)
    expect(work).toMatchObject({
      contentDir: join(tree.root, 'w'),
      customDirMissing: true,
      unsavedChanges: true
    })
  })

  it('超过最大深度的作品不会被找到', async () => {
    const deep = Array.from({ length: 9 }, (_, i) => `d${i}`).join('/')
    tree = await makeTree({ [`${deep}/work.mcscfg`]: cfg({}) })
    expect(await scanWorks(tree.root, fs)).toEqual([])
  })
})
