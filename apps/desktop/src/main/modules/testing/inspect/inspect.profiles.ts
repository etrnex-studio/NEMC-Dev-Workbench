/**
 * 性能分析结果：MCDK 以 disk 方式保存在 <MCDK 项目>/.mcdev/profiles/<任务>/（manifest.json、data.json，
 * Native 还有 capture.tracy）。一次读完整的数据集，界面据此画表格、调用树与火焰图，不再逐页查询。
 */
import { access, readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fail, ok, type Result } from '@workbench/shared'
import type {
  PerfDataset,
  PerfNode,
  PerfResultView,
  PerfThread,
  PerfZone
} from '../../../../shared/dto/logs'

const JOB_ID = /^[A-Za-z0-9_-]{1,64}$/
/** 数据集的大小、调用树的深度与节点数上限，防止异常文件拖垮界面。 */
const MAX_BYTES = 64 * 1024 * 1024
const MAX_DEPTH = 96
const MAX_NODES = 60_000

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (typeof v === 'object' && v !== null ? (v as Json) : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export const profilesOf = (mcdkProject: string): string => join(mcdkProject, '.mcdev', 'profiles')

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false
  )

/** 读不到或不是 JSON 时为空对象。 */
async function readJson(file: string): Promise<Json> {
  try {
    return obj(JSON.parse(await readFile(file, 'utf8')))
  } catch {
    return {}
  }
}

/** 已完成的采集，新的在前。 */
export async function listProfiles(mcdkProject: string): Promise<PerfResultView[]> {
  const root = profilesOf(mcdkProject)
  const dirs = await readdir(root, { withFileTypes: true }).catch(() => [])
  const found: PerfResultView[] = []
  for (const dir of dirs.filter((d) => d.isDirectory() && JOB_ID.test(d.name))) {
    const manifest = await readJson(join(root, dir.name, 'manifest.json'))
    if (manifest['state'] !== 'completed') continue
    found.push({
      jobId: dir.name,
      kind: str(manifest['kind']),
      completedAt: str(manifest['completed_at']),
      partial: manifest['partial'] === true,
      hasTrace: arr(manifest['artifacts']).includes('capture.tracy')
    })
  }
  return found.sort((a, b) => b.completedAt.localeCompare(a.completedAt))
}

function zoneOf(z: Json): PerfZone {
  return {
    id: num(z['id']),
    name: str(z['name']),
    file: str(z['sourceFile']),
    line: num(z['sourceLine']),
    thread: str(z['threadName']) || str(z['threadId']),
    calls: num(z['calls']),
    total: num(z['totalNanoseconds']),
    self: num(z['selfNanoseconds']),
    mean: num(z['meanNanoseconds']),
    max: num(z['maximumNanoseconds']),
    slowest: arr(z['slowestCalls']).map((c) => ({
      start: num(obj(c)['startNanoseconds']),
      duration: num(obj(c)['durationNanoseconds'])
    }))
  }
}

/** 调用树：超过深度或节点数上限的部分不再展开。 */
function nodesOf(list: unknown, depth: number, budget: { left: number }): PerfNode[] {
  if (depth > MAX_DEPTH) return []
  const out: PerfNode[] = []
  for (const item of arr(list)) {
    if (budget.left-- <= 0) break
    const n = obj(item)
    out.push({
      id: num(n['id']),
      name: str(n['name']),
      file: str(n['sourceFile']),
      line: num(n['sourceLine']),
      calls: num(n['calls']),
      total: num(n['totalNanoseconds']),
      self: num(n['selfNanoseconds']),
      children: nodesOf(n['children'], depth + 1, budget)
    })
  }
  return out
}

export async function readDataset(
  mcdkProject: string,
  jobId: string
): Promise<Result<PerfDataset>> {
  const dir = join(profilesOf(mcdkProject), jobId)
  const file = join(dir, 'data.json')
  if (!JOB_ID.test(jobId) || !(await exists(file))) {
    return fail('invalid', '找不到这次采集的结果', { code: 'profile_missing' })
  }
  if ((await stat(file)).size > MAX_BYTES) {
    return fail('invalid', '这次采集的结果过大，请用 Tracy Profiler 查看', {
      code: 'profile_large'
    })
  }
  const data = await readJson(file)
  const budget = { left: MAX_NODES }
  const threads: PerfThread[] = arr(data['threads']).map((t) => {
    const thread = obj(t)
    return {
      id: str(thread['id']),
      name: str(thread['name']) || str(thread['id']),
      calls: num(thread['calls']),
      total: num(thread['totalNanoseconds']),
      roots: nodesOf(thread['roots'], 0, budget)
    }
  })
  return ok({
    zones: arr(data['zones']).map((z) => zoneOf(obj(z))),
    threads,
    hasTrace: await exists(join(dir, 'capture.tracy'))
  })
}

export const traceOf = (mcdkProject: string, jobId: string): string | null =>
  JOB_ID.test(jobId) ? join(profilesOf(mcdkProject), jobId, 'capture.tracy') : null
