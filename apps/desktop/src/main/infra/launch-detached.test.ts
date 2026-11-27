import { describe, expect, it } from 'vitest'
import { launchDetached } from './launch-detached'

describe('launchDetached', () => {
  it('在工作线程中启动程序，退出后给出退出码', async () => {
    const started = await launchDetached(process.execPath, ['-e', 'process.exit(3)'], {
      cwd: process.cwd()
    })
    expect(typeof started.pid).toBe('number')
    expect(await started.exited).toBe(3)
  })

  it('程序不存在时 pid 为 null', async () => {
    const started = await launchDetached('Z:/no/such/program.exe', [], { cwd: process.cwd() })
    expect(started.pid).toBeNull()
    expect(await started.exited).toBeNull()
  })
})
