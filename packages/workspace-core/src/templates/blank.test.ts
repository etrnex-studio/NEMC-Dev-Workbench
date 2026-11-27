import { isOk } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { readManifest, packKind } from '../manifest/manifest'
import { renderTemplate, type RenderedTemplate, type TemplateOptions } from './blank'

function options(patch: Partial<TemplateOptions> = {}): TemplateOptions {
  let n = 0
  return {
    type: 'addon',
    name: '星露农场',
    description: '第一行\n第二行',
    namespace: 'star_farm',
    includeBehavior: true,
    includeResource: true,
    uuid: () => `00000000-0000-0000-0000-${String(++n).padStart(12, '0')}`,
    ...patch
  }
}

function render(patch: Partial<TemplateOptions> = {}): RenderedTemplate {
  const result = renderTemplate(options(patch))
  if (!isOk(result)) throw new Error(result.message)
  return result.value
}

function file(rendered: RenderedTemplate, path: string): string {
  const found = rendered.files.find((f) => f.path === path)
  if (!found) throw new Error(`缺少 ${path}`)
  return typeof found.content === 'string' ? found.content : ''
}

describe('renderTemplate', () => {
  it('附加包生成两个包，行为包依赖资源包', () => {
    const rendered = render({
      dependencies: [{ uuid: 'dddddddd-0000-0000-0000-000000000000', version: [2, 0, 0] }]
    })
    expect(rendered.packs).toEqual([
      { path: 'behavior_pack', kind: 'behavior' },
      { path: 'resource_pack', kind: 'resource' }
    ])
    const bp = readManifest(file(rendered, 'behavior_pack/manifest.json'))
    const rp = readManifest(file(rendered, 'resource_pack/manifest.json'))
    expect(bp && packKind(bp)).toBe('behavior')
    expect(rp && packKind(rp)).toBe('resource')
    expect(bp?.dependencies).toEqual([
      { uuid: rp?.header.uuid, version: [1, 0, 0] },
      { uuid: 'dddddddd-0000-0000-0000-000000000000', version: [2, 0, 0] }
    ])
    expect(rp?.dependencies).toEqual([])
    const uuids = [bp?.header.uuid, bp?.modules[0]?.uuid, rp?.header.uuid, rp?.modules[0]?.uuid]
    expect(new Set(uuids).size).toBe(4)
  })

  it('manifest 为两空格缩进的合法 JSON，数字数组写在一行', () => {
    const text = file(render(), 'behavior_pack/manifest.json')
    const json = JSON.parse(text) as { format_version: number; header: Record<string, unknown> }
    expect(json.format_version).toBe(2)
    expect(json.header).toMatchObject({
      name: '星露农场',
      version: [1, 0, 0],
      min_engine_version: [1, 18, 0]
    })
    expect(text).toContain('\n  "header": {\n    "name"')
    expect(text).toContain('"version": [1, 0, 0]')
    expect(text.endsWith('}\n')).toBe(true)
  })

  it('每个包都有 lang 文件，值中的换行改为空格', () => {
    const rendered = render()
    for (const pack of ['behavior_pack', 'resource_pack']) {
      for (const lang of ['zh_CN', 'en_US']) {
        expect(file(rendered, `${pack}/texts/${lang}.lang`)).toBe(
          'pack.name=星露农场\npack.description=第一行 第二行\n'
        )
      }
      expect(JSON.parse(file(rendered, `${pack}/texts/languages.json`))).toEqual(['zh_CN', 'en_US'])
    }
  })

  it('.gitignore 忽略构建产物与编辑器残留', () => {
    const lines = file(render(), '.gitignore').split('\n')
    for (const entry of [
      'builds/',
      '*.mcaddon',
      '*.mcpack',
      '.DS_Store',
      'Thumbs.db',
      '.mcs/',
      '.unSaveMark',
      'edit.log',
      'studio.json',
      'work.mcscfg'
    ]) {
      expect(lines).toContain(entry)
    }
  })

  it('材质包只有资源包，依赖写入资源包', () => {
    const dep = { uuid: 'dddddddd-0000-0000-0000-000000000000', version: [1, 0, 0] }
    const rendered = render({ type: 'texture', includeBehavior: true, dependencies: [dep] })
    expect(rendered.packs).toEqual([{ path: 'resource_pack', kind: 'resource' }])
    expect(rendered.files.some((f) => f.path.startsWith('behavior_pack/'))).toBe(false)
    expect(readManifest(file(rendered, 'resource_pack/manifest.json'))?.dependencies).toEqual([dep])
  })

  it('地图与联机大厅生成世界：包在世界的容器里，世界文件与包列表在项目根', () => {
    for (const type of ['map', 'lobby'] as const) {
      const rendered = render({ type, includeBehavior: false, includeResource: false })
      expect(rendered.packs.map((p) => p.path)).toEqual([
        'behavior_packs/star_farm_bp',
        'resource_packs/star_farm_rp'
      ])
      const paths = rendered.files.map((f) => f.path)
      for (const path of ['level.dat', 'level.dat_old', 'levelname.txt', 'db/.gitkeep']) {
        expect(paths).toContain(path)
      }
      const list = JSON.parse(String(file(rendered, 'world_behavior_packs.json'))) as unknown[]
      expect(list).toEqual([{ pack_id: expect.any(String), type: 'Addon', version: [1, 0, 0] }])
    }
  })

  it('附加包也在项目根写包列表（MC Studio 的写法）', () => {
    const list = JSON.parse(String(file(render(), 'world_resource_packs.json'))) as unknown[]
    expect(list).toHaveLength(1)
  })

  it('行为包带空的 entities/、资源包带空的 textures/（用占位文件让 Git 保留目录）', () => {
    const paths = render().files.map((f) => f.path)
    expect(paths).toContain('behavior_pack/entities/.gitkeep')
    expect(paths).toContain('resource_pack/textures/.gitkeep')
  })

  it('附加包可以只含行为包，此时没有依赖', () => {
    const rendered = render({ includeResource: false })
    expect(rendered.packs).toEqual([{ path: 'behavior_pack', kind: 'behavior' }])
    expect(file(rendered, 'behavior_pack/manifest.json')).not.toContain('dependencies')
  })

  it.each([
    ['附加包两种包都不含', { includeBehavior: false, includeResource: false }, 'template_packs'],
    ['名称为空', { name: '  ' }, 'template_name'],
    ['名称过长', { name: '长'.repeat(65) }, 'template_name'],
    ['简介过长', { description: 'x'.repeat(501) }, 'template_description'],
    ['命名空间不合法', { namespace: 'Star Farm' }, 'template_namespace'],
    ['命名空间是 minecraft', { namespace: 'minecraft' }, 'template_namespace']
  ] as const)('%s 时为 invalid', (_, patch, code) => {
    expect(renderTemplate(options(patch))).toMatchObject({ kind: 'invalid', code })
  })
})
