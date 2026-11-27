import { describe, expect, it } from 'vitest'
import type { DevPacksOverview, DevPackVersion } from '../../../../shared/dto/devpacks'
import { devpackNotices } from './devpack-notices'

const version = (name: string, patch: Partial<DevPackVersion> = {}): DevPackVersion => ({
  version: name,
  path: `D:\\game\\${name}`,
  source: 'mcstudio',
  status: 'ok',
  fileCount: 1,
  missing: 0,
  isDefault: false,
  isLatest: false,
  updating: false,
  ...patch
})

const overview = (patch: Partial<DevPacksOverview>): DevPacksOverview => ({
  supported: true,
  sources: [],
  versions: [],
  defaultVersion: null,
  hint: null,
  launchArgs: '',
  officialLatest: null,
  downloading: [],
  studioAvailable: true,
  ...patch
})

describe('开发包更新提示', () => {
  it('没有更新相关的情况时为空', () => {
    expect(devpackNotices(overview({ versions: [version('3.10.0.1')] }))).toEqual([])
  })

  it('官方新版本只在本机没有且不在下载中时提示', () => {
    const versions = [version('3.10.0.1')]
    expect(devpackNotices(overview({ versions, officialLatest: '3.11.0.2' }))).toEqual([
      { kind: 'official', version: '3.11.0.2' }
    ])
    expect(devpackNotices(overview({ versions, officialLatest: '3.10.0.1' }))).toEqual([])
    expect(
      devpackNotices(overview({ versions, officialLatest: '3.11.0.2', downloading: ['3.11.0.2'] }))
    ).toEqual([{ kind: 'downloading', version: '3.11.0.2' }])
  })

  it('更新未完成、正在下载与已下载更新的版本依次列出', () => {
    const newest = version('3.11.0.2')
    const notices = devpackNotices(
      overview({
        versions: [newest, version('3.10.0.1', { updating: true, isDefault: true })],
        downloading: ['3.12.0.1'],
        hint: 'update',
        defaultVersion: { version: '3.10.0.1', path: 'D:\\game\\3.10.0.1', explicit: true }
      })
    )
    expect(notices).toEqual([
      { kind: 'updating', version: '3.10.0.1' },
      { kind: 'downloading', version: '3.12.0.1' },
      { kind: 'newer', version: '3.11.0.2', target: newest }
    ])
  })
})
