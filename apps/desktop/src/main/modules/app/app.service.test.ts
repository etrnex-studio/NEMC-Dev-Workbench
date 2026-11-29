import { describe, expect, it } from 'vitest'
import { createAppService } from './app.service'

const base = {
  readInfo: () => ({
    name: 'x',
    version: '0.0.0',
    platform: 'win32',
    versions: { electron: '', chrome: '', node: '' }
  }),
  loadLicenses: async () => ({ entries: [], complete: true })
}

describe('createAppService.openExternal', () => {
  it('安全策略拒绝时返回 invalid', () => {
    const service = createAppService({ ...base, openExternal: () => false })
    expect(service.openExternal('file:///C:/Windows')).toMatchObject({ kind: 'invalid' })
  })

  it('允许时返回 ok', () => {
    const opened: string[] = []
    const service = createAppService({ ...base, openExternal: (url) => (opened.push(url), true) })
    expect(service.openExternal('https://example.com')).toEqual({ kind: 'ok', value: null })
    expect(opened).toEqual(['https://example.com'])
  })

  it('decideQuit 将用户选择转发给退出保护', async () => {
    const actions: string[] = []
    const service = createAppService({
      ...base,
      openExternal: () => false,
      decideQuit: async (action) => void actions.push(action)
    })
    expect(await service.decideQuit('stop-and-quit')).toEqual({ kind: 'ok', value: null })
    expect(actions).toEqual(['stop-and-quit'])
  })
})
