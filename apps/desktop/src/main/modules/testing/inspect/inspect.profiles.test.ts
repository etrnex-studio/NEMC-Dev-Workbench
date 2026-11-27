import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isOk } from '@workbench/shared'
import { listProfiles, profilesOf, readDataset, traceOf } from './inspect.profiles'

let project: string

beforeEach(async () => {
  project = await mkdtemp(join(tmpdir(), 'nw-profiles-'))
})
afterEach(async () => {
  await rm(project, { recursive: true, force: true })
})

async function job(id: string, manifest: object, data?: object): Promise<void> {
  const dir = join(profilesOf(project), id)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest))
  if (data) await writeFile(join(dir, 'data.json'), JSON.stringify(data))
}

const node = (id: number, name: string, total: number, children: object[] = []) => ({
  id,
  name,
  sourceFile: 'Level.cpp',
  sourceLine: id,
  calls: 2,
  totalNanoseconds: total,
  selfNanoseconds: total / 2,
  children
})

describe('profiles', () => {
  it('lists completed captures, newest first', async () => {
    const completed = { state: 'completed', kind: 'native.cpu', artifacts: ['capture.tracy'] }
    await job('a', { ...completed, completed_at: '2026-11-25T10:00:00Z' })
    await job('b', { ...completed, completed_at: '2026-11-26T10:00:00Z', partial: true })
    await job('c', { state: 'failed' })
    await mkdir(join(profilesOf(project), '.runtime'))
    const list = await listProfiles(project)
    expect(list.map((r) => [r.jobId, r.partial, r.hasTrace])).toEqual([
      ['b', true, true],
      ['a', false, true]
    ])
  })

  it('reads zones and per-thread call trees', async () => {
    await job(
      'a',
      { state: 'completed' },
      {
        zones: [{ id: 1, name: 'tick', threadName: 'Main', calls: 3, selfNanoseconds: 9 }],
        threads: [
          {
            id: '7',
            name: 'Main',
            totalNanoseconds: 100,
            roots: [node(1, 'tick', 100, [node(2, 'ai', 40)])]
          }
        ]
      }
    )
    const read = await readDataset(project, 'a')
    expect(isOk(read)).toBe(true)
    if (!isOk(read)) return
    expect(read.value.zones[0]).toMatchObject({ name: 'tick', thread: 'Main', calls: 3, self: 9 })
    expect(read.value.threads[0]?.roots[0]?.children[0]).toMatchObject({ name: 'ai', total: 40 })
    expect(read.value.hasTrace).toBe(false)
  })

  it('rejects job ids that could leave the profiles folder', async () => {
    expect(isOk(await readDataset(project, '../x'))).toBe(false)
    expect(traceOf(project, '..')).toBeNull()
  })
})
