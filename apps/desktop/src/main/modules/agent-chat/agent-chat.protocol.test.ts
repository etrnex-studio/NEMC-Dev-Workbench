/** agent-chat 协议纯函数单测：配置归一化、auto_safe 严格权限策略、UI 磁盘路径检测、富内容提取与流式脱敏。 */
import type { RequestPermissionRequest } from '@agentclientprotocol/sdk'
import { redactSecrets } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import type { AgentChatStreamEvent } from '../../../shared/dto/agent-chat'
import {
  dispatchSessionUpdate,
  evaluatePermissionPolicy,
  extractContentText,
  normalizeConfigOptions,
  touchesUiJsonOnDisk
} from './agent-chat.protocol'

function makePerm(
  kind: string,
  title: string,
  opts?: {
    readonly rawInput?: unknown
    readonly options?: RequestPermissionRequest['options']
  }
): RequestPermissionRequest {
  return {
    sessionId: 's1',
    toolCall: {
      toolCallId: 't1',
      kind: kind as never,
      title,
      ...(opts?.rawInput !== undefined ? { rawInput: opts.rawInput } : {})
    },
    options: opts?.options ?? [
      { optionId: 'allow_once', name: 'Allow', kind: 'allow_once' },
      { optionId: 'reject_once', name: 'Reject', kind: 'reject_once' }
    ]
  }
}

describe('agent-chat protocol', () => {
  it('normalizes ACP v1 configOptions and falls back to legacy models/modes', () => {
    const v1 = normalizeConfigOptions({
      configOptions: [
        {
          id: 'model',
          name: 'Model',
          category: 'model',
          type: 'select',
          currentValue: 'm1',
          options: [{ value: 'm1', name: 'Model 1' }]
        },
        {
          id: 'thought_level',
          name: 'Thinking',
          category: 'thought_level',
          type: 'select',
          currentValue: 'high',
          options: [
            { value: 'low', name: 'Low' },
            { value: 'high', name: 'High' }
          ]
        }
      ]
    })
    expect(v1.map((o) => o.id)).toEqual(['model', 'thought_level'])

    const legacy = normalizeConfigOptions({
      models: { currentModelId: 'g1', availableModels: [{ modelId: 'g1', name: 'G1' }] },
      modes: { currentModeId: 'plan', availableModes: [{ id: 'plan', name: 'Plan' }] }
    })
    expect(legacy).toHaveLength(2)
    expect(legacy[0]).toMatchObject({ id: 'model', currentValue: 'g1' })
    expect(legacy[1]).toMatchObject({ id: 'mode', currentValue: 'plan' })
  })

  it('restricts auto_safe strictly to read/search/think and never falls back to allow_always', () => {
    expect(evaluatePermissionPolicy('ask', makePerm('read', 'Read file')).auto).toBe(false)
    expect(evaluatePermissionPolicy('auto_safe', makePerm('read', 'Read file'))).toEqual({
      auto: true,
      optionId: 'allow_once'
    })
    expect(evaluatePermissionPolicy('auto_safe', makePerm('search', 'Grep')).auto).toBe(true)
    expect(evaluatePermissionPolicy('auto_safe', makePerm('think', 'Think')).auto).toBe(true)

    // 写文件、网络抓取、执行、删除与任意 other 标题均不得自动放行
    expect(evaluatePermissionPolicy('auto_safe', makePerm('edit', 'Edit file')).auto).toBe(false)
    expect(evaluatePermissionPolicy('auto_safe', makePerm('move', 'Move file')).auto).toBe(false)
    expect(evaluatePermissionPolicy('auto_safe', makePerm('fetch', 'Fetch url')).auto).toBe(false)
    expect(evaluatePermissionPolicy('auto_safe', makePerm('execute', 'Run shell')).auto).toBe(false)
    expect(evaluatePermissionPolicy('auto_safe', makePerm('delete', 'Delete file')).auto).toBe(
      false
    )
    expect(
      evaluatePermissionPolicy(
        'auto_safe',
        makePerm('other', 'Run mcp_nemc-workbench_studio_ui_mutate')
      ).auto
    ).toBe(false)

    // 仅存在 allow_always 时不得自动降级选中
    const onlyAlways = makePerm('read', 'Read file', {
      options: [{ optionId: 'always', name: 'Always', kind: 'allow_always' }]
    })
    expect(evaluatePermissionPolicy('auto_safe', onlyAlways).auto).toBe(false)
    expect(evaluatePermissionPolicy('auto_all', onlyAlways).auto).toBe(false)

    expect(evaluatePermissionPolicy('auto_all', makePerm('execute', 'Run shell')).auto).toBe(true)
  })

  it('detects ui/*.json disk touches via title, rawInput, and non-anchored paths without studio_ui_ bypass', () => {
    expect(touchesUiJsonOnDisk(makePerm('edit', 'studio_ui_ write ui/hud.json:12'))).toBe(true)
    expect(
      touchesUiJsonOnDisk(
        makePerm('edit', 'Write file', { rawInput: { path: 'pack/ui/main_screen.jsonc' } })
      )
    ).toBe(true)
    expect(touchesUiJsonOnDisk(makePerm('other', 'mcp_nemc-workbench_studio_ui_mutate'))).toBe(
      false
    )
  })

  it('redacts secrets in agent_message_chunk and agent_thought_chunk updates', () => {
    const emitted: AgentChatStreamEvent[] = []
    const secret = 'tok_super_secret_987654'
    const bridge = {
      chatId: 'c1',
      getTurnId: () => 't1',
      isReplaying: () => false,
      setCommands: () => undefined,
      getConfigOptions: () => [],
      setConfigOptions: () => undefined,
      redact: (text: string) => redactSecrets(text, [secret]),
      emit: (e: AgentChatStreamEvent) => emitted.push(e)
    }
    dispatchSessionUpdate(
      {
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: `Using ${secret} and Bearer abcdef123456` }
      },
      bridge
    )
    dispatchSessionUpdate(
      {
        sessionUpdate: 'agent_thought_chunk',
        content: { type: 'text', text: `Thinking about ${secret}` }
      },
      bridge
    )
    expect(emitted).toHaveLength(2)
    expect(JSON.stringify(emitted)).not.toContain(secret)
    expect(JSON.stringify(emitted)).not.toContain('abcdef123456')
  })

  it('extracts text and resource_link into clickable markdown', () => {
    expect(
      extractContentText({
        type: 'resource_link',
        name: 'hud.json',
        uri: 'file:///D:/proj/ui/hud.json'
      })
    ).toBe('[hud.json](file:///D:/proj/ui/hud.json)')
  })
})
