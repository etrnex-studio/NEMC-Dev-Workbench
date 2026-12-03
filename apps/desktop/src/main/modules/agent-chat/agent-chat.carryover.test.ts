/** agent-chat 会话恢复与上下文续传回归测试：校验 session/load 零回放降级、条件注入 priorContext 与防串台。 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { agent, ndJsonStream, PROTOCOL_VERSION } from '@agentclientprotocol/sdk'
import { isOk, ok } from '@workbench/shared'
import { afterEach, describe, expect, it } from 'vitest'
import type { AgentChatStreamEvent } from '../../../shared/dto/agent-chat'
import { createAgentChatService } from './agent-chat.service'

const tempDirs: string[] = []
function tempHistoryFile(): string {
  const dir = mkdtempSync(join(tmpdir(), 'nw-agent-carryover-'))
  tempDirs.push(dir)
  return join(dir, 'history.json')
}
afterEach(() => {
  while (tempDirs.length > 0) rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

function createPair() {
  const c2a = new TransformStream<Uint8Array, Uint8Array>()
  const a2c = new TransformStream<Uint8Array, Uint8Array>()
  return {
    clientStream: ndJsonStream(c2a.writable, a2c.readable),
    agentStream: ndJsonStream(a2c.writable, c2a.readable)
  }
}

async function waitDone(events: AgentChatStreamEvent[], turnId: string): Promise<void> {
  const deadline = Date.now() + 2000
  while (Date.now() < deadline) {
    if (events.some((e) => e.type === 'turn_done' && e.turnId === turnId)) return
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error(`Timed out waiting for turn_done ${turnId}`)
}

function buildTestService(opts: {
  readonly replayOnLoad: boolean
  readonly prompts: string[]
  readonly events: AgentChatStreamEvent[]
  readonly mcpUrls?: string[]
}) {
  let seq = 0
  const mockAgent = agent({ name: 'carryover-agent' })
    .onRequest('initialize', async () => ({
      protocolVersion: PROTOCOL_VERSION,
      agentCapabilities: { loadSession: true }
    }))
    .onRequest('session/load', async ({ params, client }) => {
      const first = params.mcpServers?.[0]
      if (first && 'url' in first) opts.mcpUrls?.push(first.url)
      if (opts.replayOnLoad) {
        await client.notify('session/update', {
          sessionId: params.sessionId,
          update: {
            sessionUpdate: 'user_message_chunk',
            content: { type: 'text', text: 'earlier user turn' }
          }
        })
      }
      return {}
    })
    .onRequest('session/new', async ({ params }) => {
      const first = params.mcpServers?.[0]
      if (first && 'url' in first) opts.mcpUrls?.push(first.url)
      return { sessionId: `sess_new_${++seq}` }
    })
    .onRequest('session/prompt', async ({ params }) => {
      const text = params.prompt
        .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
      opts.prompts.push(text)
      return { stopReason: 'end_turn' }
    })

  return createAgentChatService({
    spawnAcp: async () => {
      const pair = createPair()
      const conn = mockAgent.connect(pair.agentStream)
      return ok({
        stream: pair.clientStream,
        exited: conn.closed.then(() => 0),
        recentStderr: () => '',
        kill: () => conn.close()
      })
    },
    listAgents: async () => [],
    resolveLaunch: async () =>
      ok({
        agentId: 'antigravity',
        name: 'Antigravity',
        acpMode: 'native',
        command: 'C:/bin/agy.exe',
        args: ['acp'],
        bridgePackage: null
      }),
    mcpConnection: async (domain) => ({
      running: true,
      url:
        domain === 'jsonui'
          ? 'http://127.0.0.1:42619/mcp?mode=compact&scope=studio_ui'
          : 'http://127.0.0.1:42619/mcp?mode=compact',
      token: 'tok'
    }),
    mcpStatus: () => ({ enabled: false, running: false, port: 42619 }),
    enableMcp: async () => ({ enabled: true, running: true, port: 42619 }),
    projectDirOf: async () => ok('C:/workspace/demo'),
    createCheckpoint: async () => null,
    restoreCheckpoint: async () => ok(null),
    historyFile: tempHistoryFile(),
    publish: (_ch, payload) => {
      opts.events.push(payload as AgentChatStreamEvent)
    },
    appVersion: '0.1.1-beta',
    logger: { debug() {}, info() {}, warn() {}, error() {} }
  })
}

describe('agent-chat session carryover & anti-bleed', () => {
  it('injects priorContext when session/load replays zero messages, skips on live follow-up, and isolates null resumeSessionId', async () => {
    const prompts: string[] = []
    const events: AgentChatStreamEvent[] = []
    const mcpUrls: string[] = []
    const service = buildTestService({ replayOnLoad: false, prompts, events, mcpUrls })

    const conn = await service.connect({
      chatId: 'c1',
      agentId: 'antigravity',
      projectId: 'p1',
      domain: 'jsonui',
      resumeSessionId: 'stale_sess'
    })
    expect(isOk(conn)).toBe(true)
    if (!isOk(conn)) return
    expect(conn.value.resumed).toBe(false)

    const turn1 = await service.send({
      chatId: 'c1',
      agentId: 'antigravity',
      projectId: 'p1',
      domain: 'jsonui',
      prompt: '继续',
      priorContext: '[Prior] User: 优化流体槽布局',
      resumeSessionId: conn.value.acpSessionId
    })
    expect(isOk(turn1)).toBe(true)
    if (!isOk(turn1)) return
    await waitDone(events, turn1.value.turnId)
    expect(prompts[0]).toContain('[Prior] User: 优化流体槽布局')

    // 同一活会话后续消息不再重复注入 priorContext
    const turn2 = await service.send({
      chatId: 'c1',
      agentId: 'antigravity',
      projectId: 'p1',
      domain: 'jsonui',
      prompt: '再调窄一点',
      priorContext: '[Prior] User: 优化流体槽布局',
      resumeSessionId: conn.value.acpSessionId
    })
    expect(isOk(turn2)).toBe(true)
    if (!isOk(turn2)) return
    await waitDone(events, turn2.value.turnId)
    expect(prompts[1]).not.toContain('[Prior] User: 优化流体槽布局')

    // 新对话（resumeSessionId=null）不复用旧活会话，防止跨会话串台
    const fresh = await service.connect({
      chatId: 'c1',
      agentId: 'antigravity',
      projectId: 'p1',
      domain: 'jsonui',
      resumeSessionId: null
    })
    expect(isOk(fresh)).toBe(true)
    if (isOk(fresh)) {
      expect(fresh.value.acpSessionId).not.toBe(conn.value.acpSessionId)
      expect(fresh.value.resumed).toBe(false)
    }

    // 同一 chatId 切换编辑域时强制淘汰旧会话并重建，彻底解除旧域 MCP 注入
    const beforeCount = mcpUrls.length
    const switched = await service.connect({
      chatId: 'c1',
      agentId: 'antigravity',
      projectId: 'p1',
      domain: 'workspace',
      resumeSessionId: isOk(fresh) ? fresh.value.acpSessionId : null
    })
    expect(isOk(switched)).toBe(true)
    expect(mcpUrls.length).toBe(beforeCount + 1)
    expect(mcpUrls[0]).toBe('http://127.0.0.1:42619/mcp?mode=compact&scope=studio_ui')
    expect(mcpUrls.at(-1)).toBe('http://127.0.0.1:42619/mcp?mode=compact')
    service.dispose()
  })

  it('skips priorContext when session/load genuinely replays prior history', async () => {
    const prompts: string[] = []
    const events: AgentChatStreamEvent[] = []
    const service = buildTestService({ replayOnLoad: true, prompts, events })

    const conn = await service.connect({
      chatId: 'c2',
      agentId: 'antigravity',
      projectId: 'p1',
      domain: 'jsonui',
      resumeSessionId: 'real_remote_sess'
    })
    expect(isOk(conn)).toBe(true)
    if (!isOk(conn)) return
    expect(conn.value.resumed).toBe(true)

    const turn = await service.send({
      chatId: 'c2',
      agentId: 'antigravity',
      projectId: 'p1',
      domain: 'jsonui',
      prompt: '继续',
      priorContext: '[Prior] should not duplicate',
      resumeSessionId: conn.value.acpSessionId
    })
    expect(isOk(turn)).toBe(true)
    if (!isOk(turn)) return
    await waitDone(events, turn.value.turnId)
    expect(prompts[0]).not.toContain('[Prior] should not duplicate')
    service.dispose()
  })
})
