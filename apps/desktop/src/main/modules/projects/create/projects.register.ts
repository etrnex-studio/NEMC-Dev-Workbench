import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import {
  detectProject,
  workbenchForRegistration,
  type Detection,
  type FileSystemPort,
  type WorkbenchFile
} from '@workbench/workspace-core'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ProjectType, RegisterPlanView } from '../../../../shared/dto/projects'
import { idFor, initRepo, newEntry, ownerFor, stageAndMove } from './projects.create'
import { samePath, type IndexAccess } from '../projects.index'
import { writeMarker } from '../projects.marker'
import type { ProjectsDeps } from '../projects.ports'
import type { ProjectEntry } from '../projects.schema'
import { detectedPackView } from '../projects.view'

interface Plan {
  readonly path: string
  readonly detection: Detection
  readonly alreadyRepo: boolean
  readonly repoRoot: string | null
}

const PLAN_TTL_MS = 30 * 60_000

/** 原位置登记的计划只保存在主进程；界面拿到的是计划 ID，确认时回传，界面不能改写路径。 */
export function createPlans() {
  const plans = new Map<string, Plan & { at: number }>()
  return {
    put(plan: Plan): string {
      const id = randomUUID()
      for (const [key, p] of plans) if (Date.now() - p.at > PLAN_TTL_MS) plans.delete(key)
      plans.set(id, { ...plan, at: Date.now() })
      return id
    },
    take(id: string): Plan | undefined {
      const plan = plans.get(id)
      plans.delete(id)
      return plan
    }
  }
}

function planView(planId: string, plan: Plan): RegisterPlanView {
  const { detection } = plan
  return {
    planId,
    path: plan.path,
    name: detection.workbench?.name ?? detection.packs[0]?.name ?? basename(plan.path),
    type: detection.type,
    packs: detection.packs.map(detectedPackView),
    hasWorld: detection.hasWorld,
    alreadyProject: detection.kind === 'workbench',
    alreadyRepo: plan.alreadyRepo,
    repoRoot: plan.repoRoot,
    warnings: detection.reason ? [detection.reason] : []
  }
}

/** 文件夹是否已在仓库中；位于上层仓库时给出仓库根目录。 */
async function repoOf(
  deps: ProjectsDeps,
  dir: string
): Promise<{ alreadyRepo: boolean; repoRoot: string | null }> {
  const repo = await deps.repo()
  const status = repo ? await repo.status(dir) : null
  const value = status && isOk(status) && status.value.isRepo ? status.value : null
  if (!value) return { alreadyRepo: false, repoRoot: null }
  const root = value.root ? resolve(value.root) : null
  return { alreadyRepo: true, repoRoot: root && !samePath(root, resolve(dir)) ? root : null }
}

export async function planRegister(
  deps: ProjectsDeps,
  fs: FileSystemPort,
  plans: ReturnType<typeof createPlans>
): Promise<Result<RegisterPlanView>> {
  const chosen = await deps.chooseDir('registerProject')
  if (!isOk(chosen)) return chosen
  const detection = await detectProject(chosen.value, fs)
  if (detection.kind === 'none' || detection.kind === 'mcstudio') {
    const reason =
      detection.kind === 'mcstudio'
        ? '这是官方工作站的作品目录，请使用“从 MC Studio 导入”'
        : (detection.reason ?? '没有找到 manifest.json 或 .mcwb/workbench.json')
    return fail('invalid', reason, { code: 'not_a_project' })
  }
  const plan = { path: chosen.value, detection, ...(await repoOf(deps, chosen.value)) }
  return ok(planView(plans.put(plan), plan))
}

/** 确认登记：写入标记（已是工作台项目时沿用它的 ID）、按需初始化仓库、登记为外部项目。 */
export async function register(
  deps: ProjectsDeps,
  index: IndexAccess,
  input: { plan: Plan; name: string; initGit: boolean; type: ProjectType | null }
): Promise<Result<{ entry: ProjectEntry; warning: string | null }>> {
  const { plan } = input
  const current = await index.read()
  if (
    current.projects.some(
      (p) => p.location.kind === 'external' && samePath(p.location.path, plan.path)
    )
  ) {
    return fail('invalid', '这个文件夹已经登记过了', { code: 'already_registered' })
  }
  const existing = plan.detection.workbench
  const id = await idFor(index, existing)
  const type = input.type ?? undefined
  const workbench: WorkbenchFile = existing
    ? { ...existing, id, name: input.name, type: type ?? existing.type }
    : {
        ...workbenchForRegistration(plan.detection, {
          id,
          name: input.name,
          workbenchVersion: deps.appVersion,
          type
        }),
        owner: await ownerFor(deps)
      }
  await writeMarker(plan.path, workbench)
  const entry = newEntry(workbench, { kind: 'external', path: plan.path })
  await index.update((f) => ({ ...f, projects: [...f.projects, entry] }))
  const warning =
    input.initGit && !plan.alreadyRepo
      ? await initRepo(await deps.repo(), plan.path, '登记到 NEMC Workbench')
      : null
  return ok({ entry, warning })
}

/** 克隆到 tmp/，识别成功后移入资源库并登记；识别失败时删除克隆结果。 */
export async function cloneProject(
  deps: ProjectsDeps,
  index: IndexAccess,
  input: { url: string; fs: FileSystemPort; signal?: AbortSignal }
): Promise<Result<ProjectEntry>> {
  const repo = await deps.repo()
  if (!repo) return fail('invalid', '没有可用的 Git，请先在设置中检测', { code: 'git_missing' })
  const name =
    decodeURIComponent(basename(new URL(input.url).pathname)).replace(/\.git$/i, '') || 'project'
  // 克隆与识别在临时目录的回调里完成，结果经这个对象带出
  const made: { workbench: WorkbenchFile | null } = { workbench: null }
  const moved = await stageAndMove(index, name, async (staging) => {
    await rm(staging, { recursive: true, force: true })
    const cloned = await repo.clone({
      url: input.url,
      dest: staging,
      token: await deps.github.token(),
      onProgress: deps.publishClone,
      signal: input.signal
    })
    if (!isOk(cloned)) return cloned
    const detection = await detectProject(staging, input.fs)
    if (detection.kind === 'none' || detection.kind === 'mcstudio') {
      return fail('invalid', '克隆的仓库里没有找到基岩版项目（manifest.json）', {
        code: 'not_a_project'
      })
    }
    const id = await idFor(index, detection.workbench)
    const created = { method: 'clone' as const, workbench: deps.appVersion }
    made.workbench = detection.workbench
      ? { ...detection.workbench, id }
      : {
          ...workbenchForRegistration(detection, { id, name, workbenchVersion: deps.appVersion }),
          createdWith: created
        }
    await writeMarker(staging, made.workbench)
    return ok(null)
  })
  if (!isOk(moved)) return moved
  if (!made.workbench) return fail('internal', '克隆失败', { code: 'clone_failed' })
  const entry = newEntry(made.workbench, { kind: 'library', dir: moved.value.dir })
  await index.update((f) => ({ ...f, projects: [...f.projects, entry] }))
  return ok(entry)
}
