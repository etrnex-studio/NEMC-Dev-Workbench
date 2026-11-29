import { fail, ok } from '@workbench/shared'
import { describe, expect, it, vi } from 'vitest'
import { createRegistry } from './logs/logs.registry'
import { createTestingControl } from './testing.control'
import type { TestingCtx } from './testing.ctx'
import type { McdkCliPort, SessionPort } from './testing.ports'

const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }

function createFixture() {
  const sessions = new Map<string, SessionPort[]>()
  const cli: McdkCliPort = {
    run: vi.fn(),
    ps: vi.fn(async (project) => ok(sessions.get(project) ?? [])),
    call: vi.fn(),
    stop: vi.fn(async (target) => {
      const list = sessions.get(target.project) ?? []
      sessions.set(
        target.project,
        list.map((s) => (s.name === target.session ? { ...s, state: 'exited', exitCode: 0 } : s))
      )
      return ok(null)
    }),
    laneRemove: vi.fn()
  }
  const registry = createRegistry({
    cli: async () => ok(cli),
    publish: vi.fn(),
    logger,
    onEnded: vi.fn()
  })
  const ctx = {
    deps: { mcdk: { cli: async () => ok(cli) } },
    registry
  } as unknown as TestingCtx
  return {
    sessions,
    cli,
    registry,
    control: createTestingControl(ctx, { waitStepMs: 5, waitRounds: 3 })
  }
}

function addInstance(
  fixture: ReturnType<typeof createFixture>,
  id: string,
  projectId: string,
  session: string
) {
  const project = `D:/p/${projectId}`
  fixture.sessions.set(project, [
    ...(fixture.sessions.get(project) ?? []),
    { name: session, state: 'game_ready', readyCount: 1, laneRoot: '', worldFolderName: '' }
  ])
  fixture.registry.addLive({
    id,
    kind: 'live',
    projectId,
    projectName: projectId,
    saveId: `s-${id}`,
    saveName: id,
    startedAt: 1,
    target: { project, session },
    writer: null
  })
}

describe('测试运行控制', () => {
  it('按项目或全局统计运行中的实例，无运行时 stopAll 直接成功', async () => {
    const fixture = createFixture()
    expect(fixture.control.hasRunning()).toBe(false)
    expect(fixture.control.runningCount()).toBe(0)
    expect(await fixture.control.stopAll()).toEqual(ok(null))
    expect(fixture.cli.stop).not.toHaveBeenCalled()

    addInstance(fixture, 'i1', 'p1', 'nw-s1')
    addInstance(fixture, 'i2', 'p1', 'nw-s2')
    addInstance(fixture, 'i3', 'p2', 'nw-s3')
    expect(fixture.control.hasRunning('p1')).toBe(true)
    expect(fixture.control.runningCount('p1')).toBe(2)
    expect(fixture.control.runningCount('p2')).toBe(1)
    expect(fixture.control.runningCount()).toBe(3)
    expect(fixture.control.hasRunning('p3')).toBe(false)
  })

  it('stopAll(projectId) 只停止该项目的实例并等待退出', async () => {
    const fixture = createFixture()
    addInstance(fixture, 'i1', 'p1', 'nw-s1')
    addInstance(fixture, 'i2', 'p2', 'nw-s2')

    const stopped = await fixture.control.stopAll('p1')
    expect(stopped.kind).toBe('ok')
    expect(fixture.cli.stop).toHaveBeenCalledOnce()
    expect(fixture.cli.stop).toHaveBeenCalledWith({ project: 'D:/p/p1', session: 'nw-s1' })
    expect(fixture.control.hasRunning('p1')).toBe(false)
    expect(fixture.control.hasRunning('p2')).toBe(true)

    const allStopped = await fixture.control.stopAll()
    expect(allStopped.kind).toBe('ok')
    expect(fixture.control.runningCount()).toBe(0)
  })

  it('实例未能按时退出时返回失败', async () => {
    const fixture = createFixture()
    addInstance(fixture, 'i1', 'p1', 'nw-s1')
    vi.mocked(fixture.cli.stop).mockResolvedValueOnce(
      fail('invalid', '停止失败', { code: 'mcdk_failed', params: { exitCode: '1', detail: '' } })
    )

    const result = await fixture.control.stopAll('p1')
    expect(result.kind).toBe('invalid')
    if (result.kind !== 'ok') expect(result.code).toBe('mcdk_failed')
  })
})
