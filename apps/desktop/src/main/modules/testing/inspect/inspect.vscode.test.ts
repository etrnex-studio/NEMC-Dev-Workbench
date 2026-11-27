import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { modpcPort, writeLaunchConfig } from './inspect.vscode'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'nw-vscode-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const launch = () => join(dir, '.vscode', 'launch.json')

describe('VS Code 调试配置', () => {
  it('只在开启时给出端口', () => {
    expect(modpcPort({ modpc_debugger: { enabled: true, port: 5632 } })).toBe(5632)
    expect(modpcPort({ modpc_debugger: { enabled: false, port: 5632 } })).toBeNull()
    expect(modpcPort({})).toBeNull()
  })

  it('保留已有的配置，同名的替换', async () => {
    await mkdir(join(dir, '.vscode'))
    await writeFile(
      launch(),
      JSON.stringify({ version: '0.2.0', configurations: [{ name: 'Mine' }] })
    )
    await writeLaunchConfig(dir, 5632)
    await writeLaunchConfig(dir, 6000)
    const doc = JSON.parse(await readFile(launch(), 'utf8'))
    expect(doc.configurations).toHaveLength(2)
    expect(doc.configurations[0]).toEqual({ name: 'Mine' })
    expect(doc.configurations[1]).toMatchObject({ type: 'debugpy', connect: { port: 6000 } })
  })

  it('含注释无法解析时不改文件', async () => {
    await mkdir(join(dir, '.vscode'))
    await writeFile(launch(), '// mine\n{}')
    expect(await writeLaunchConfig(dir, 5632)).toMatchObject({ code: 'launch_unparsable' })
    expect(await readFile(launch(), 'utf8')).toBe('// mine\n{}')
  })
})
