/** mcp.runtime 单元测试：验证启停队列在异常后自动恢复，不会永久毒化后续启停操作。 */
import { describe, expect, it, vi } from 'vitest'
import { ok } from '@workbench/shared'
import { createMcpServer } from '@workbench/mcp-server'
import type { Logger } from '../../infra/logger'
import { createRuntime } from './mcp.runtime'

const silent: Logger = { debug() {}, info() {}, warn() {}, error() {} }

function makeServer() {
  return createMcpServer({
    info: { name: 'test', title: 'Test', version: '0.0.0' },
    instructions: () => '',
    tools: () => [],
    callTool: async () => null
  })
}

describe('createRuntime', () => {
  it('listener.close() 抛错后队列自动恢复，后续 apply 仍可重新监听', async () => {
    let calls = 0
    const rt = createRuntime({
      server: makeServer(),
      listen: async (port) => {
        calls += 1
        if (calls === 1) {
          return ok({
            port,
            close: async () => {
              throw new Error('close boom')
            }
          })
        }
        return ok({ port, close: async () => undefined })
      },
      token: () => 'tok',
      changed: vi.fn(),
      logger: silent
    })

    await rt.apply({ enabled: true, port: 42619 })
    expect(rt.status().state).toBe('running')

    await expect(rt.stop()).rejects.toThrow('close boom')
    expect(rt.status().state).toBe('stopped')

    await rt.apply({ enabled: true, port: 42620 })
    expect(rt.status().state).toBe('running')
    await rt.stop()
    expect(rt.status().state).toBe('stopped')
  })

  it('listen 意外抛出异常后队列不毒化，后续 apply 可正常恢复', async () => {
    let attempt = 0
    const rt = createRuntime({
      server: makeServer(),
      listen: async (port) => {
        attempt += 1
        if (attempt === 1) throw new Error('unexpected listen error')
        return ok({ port, close: async () => undefined })
      },
      token: () => 'tok',
      changed: vi.fn(),
      logger: silent
    })

    await expect(rt.apply({ enabled: true, port: 42619 })).rejects.toThrow(
      'unexpected listen error'
    )
    await rt.apply({ enabled: true, port: 42619 })
    expect(rt.status().state).toBe('running')
    await rt.stop()
  })
})
