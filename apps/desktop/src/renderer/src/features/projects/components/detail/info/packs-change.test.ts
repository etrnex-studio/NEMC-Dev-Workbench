import { describe, expect, it } from 'vitest'
import type { ProjectPackView } from '../../../../../../../shared/dto/projects'
import { formOf, mixedVersions, packsChange } from './packs-change'

const pack = (path: string, version = '1.0.0'): ProjectPackView => ({
  path,
  kind: path === 'bp' ? 'behavior' : 'resource',
  name: path.toUpperCase(),
  description: '',
  uuid: `${path}-uuid`,
  version,
  minEngine: '',
  dependencies: []
})

describe('packsChange', () => {
  it('没有改动时为 null', () => {
    const packs = [pack('bp'), pack('rp')]
    expect(packsChange(packs, { version: '1.0.0', packs: formOf(packs) })).toBeNull()
  })

  it('只带改过的字段；版本不一致时同样的版本也要提交', () => {
    const packs = [pack('bp'), pack('rp', '1.1.0')]
    const form = formOf(packs)
    if (form[0]) form[0].name = ' 新名称 '
    if (form[1]) form[1].minEngine = '1.20.0'
    expect(mixedVersions(packs)).toBe(true)
    expect(packsChange(packs, { version: '1.0.0', packs: form })).toEqual({
      version: '1.0.0',
      packs: [
        { path: 'bp', name: '新名称' },
        { path: 'rp', minEngine: '1.20.0' }
      ]
    })
  })
})
