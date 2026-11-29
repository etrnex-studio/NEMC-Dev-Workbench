/**
 * 导入压缩包（.mcaddon / .mcpack / .mcworld / .zip）与从平台组件创建：先解压到 tmp/ 识别并给出计划，
 * 确认后整体移入资源库、写入标记、按需初始化仓库并登记；来自平台组件时同时关联该组件。
 */
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rm } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve } from 'node:path'
import {
  detectProject,
  safeDirName,
  workbenchForRegistration,
  type Detection,
  type FileSystemPort,
  type WorkbenchFile
} from '@workbench/workspace-core'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ArchivePlanView, ProjectType } from '../../../../shared/dto/projects'
import { extractZip, zipBudget } from '../../../infra/zip-archive'
import { idFor, initRepo, newEntry, ownerFor } from './projects.create'
import type { IndexAccess } from '../projects.index'
import { platformCover } from '../info/projects.appearance'
import { writeMarker } from '../projects.marker'
import { accountKey, newSalt } from '../packaging/projects.owner'
import type { ProjectsDeps } from '../projects.ports'
import type { ProjectEntry } from '../projects.schema'
import { detectedPackView } from '../projects.view'
import { isDirectory } from '../../../infra/fs-probe'

export interface ArchivePlan {
  /** tmp/ 下的解压目录；确认或过期后删除。 */
  readonly dir: string
  /** 项目内容所在的目录（压缩包只有一个顶层目录时为它）。 */
  readonly root: string
  readonly fileName: string
  readonly detection: Detection
  readonly componentId: string | null
  readonly at: number
}

const PLAN_TTL_MS = 30 * 60_000
const NESTED = /\.(mcpack|mcworld|mctemplate)$/i
export const ARCHIVE_EXTENSIONS = ['mcaddon', 'mcpack', 'mcworld', 'mctemplate', 'zip']

/** 计划保存在主进程，界面只拿到 planId；过期的计划连同解压目录一起删除。 */
export function createArchivePlans() {
  const plans = new Map<string, ArchivePlan>()
  const sweep = () => {
    for (const [id, plan] of plans) {
      if (Date.now() - plan.at < PLAN_TTL_MS) continue
      plans.delete(id)
      void rm(plan.dir, { recursive: true, force: true })
    }
  }
  return {
    put(plan: ArchivePlan): string {
      sweep()
      const id = randomUUID()
      plans.set(id, plan)
      return id
    },
    take(id: string): ArchivePlan | undefined {
      const plan = plans.get(id)
      plans.delete(id)
      return plan
    }
  }
}

/** 只有一个顶层目录时以它为内容目录。 */
async function contentRoot(dest: string): Promise<string> {
  const top = await readdir(dest)
  const only = top.length === 1 ? top[0] : undefined
  return only && (await isDirectory(join(dest, only))) ? join(dest, only) : dest
}

function safeNestedDest(root: string, name: string): string | null {
  const stem = basename(name, extname(name))
  if (!stem || stem === '.' || stem === '..' || /[\\/]/.test(stem)) return null
  const target = resolve(root, stem)
  const rel = relative(resolve(root), target)
  if (!rel || rel === '..' || rel.startsWith('..') || isAbsolute(rel)) return null
  return target
}

/** 解压；内容目录中的 .mcpack / .mcworld（.mcaddon 里的包）再各解压一层，合计不超过同一份额度。 */
async function unpack(file: string, dest: string): Promise<Result<string>> {
  const budget = zipBudget()
  const done = await extractZip(file, dest, budget)
  if (!isOk(done)) return done
  const root = await contentRoot(dest)
  for (const name of await readdir(root)) {
    if (!NESTED.test(name) || (await isDirectory(join(root, name)))) continue
    const target = safeNestedDest(root, name)
    if (!target) {
      return fail('invalid', `嵌套压缩包名称无效：${name}`, { code: 'bad_archive' })
    }
    const inner = await extractZip(join(root, name), target, budget)
    if (!isOk(inner)) return inner
    await rm(join(root, name), { force: true })
  }
  return ok(root)
}

function planView(planId: string, plan: ArchivePlan): ArchivePlanView {
  const { detection } = plan
  return {
    planId,
    fileName: plan.fileName,
    name:
      detection.workbench?.name ??
      detection.packs[0]?.name ??
      basename(plan.fileName, extname(plan.fileName)),
    type: detection.type,
    packs: detection.packs.map(detectedPackView),
    hasWorld: detection.hasWorld,
    componentId: plan.componentId,
    warnings: detection.reason ? [detection.reason] : []
  }
}

/** 解压到 tmp/archive-*，识别失败时删除解压目录。 */
export async function planArchive(
  ctx: { fs: FileSystemPort; tmp: string; plans: ReturnType<typeof createArchivePlans> },
  input: { file: string; componentId: string | null; fileName?: string }
): Promise<Result<ArchivePlanView>> {
  const dir = join(ctx.tmp, `archive-${randomUUID()}`)
  await mkdir(dir, { recursive: true })
  const root = await unpack(input.file, dir)
  const detection = isOk(root) ? await detectProject(root.value, ctx.fs) : null
  if (!isOk(root) || !detection || detection.kind === 'none' || detection.kind === 'mcstudio') {
    await rm(dir, { recursive: true, force: true })
    if (!isOk(root)) return root
    return fail('invalid', detection?.reason ?? '压缩包中没有找到基岩版的包', {
      code: 'not_a_project'
    })
  }
  const plan: ArchivePlan = {
    dir,
    root: root.value,
    fileName: input.fileName ?? basename(input.file),
    detection,
    componentId: input.componentId,
    at: Date.now()
  }
  return ok(planView(ctx.plans.put(plan), plan))
}

/** 标记文件：压缩包里已有工作台标记时沿用（不带绑定）；来自平台组件时写入当前账号的绑定。 */
async function workbenchFor(
  deps: ProjectsDeps,
  input: { index: IndexAccess; plan: ArchivePlan; name: string; type: ProjectType | null }
): Promise<WorkbenchFile> {
  const { plan, name } = input
  const type = input.type ?? undefined
  const id = await idFor(input.index, plan.detection.workbench)
  const method = plan.componentId ? ('platform' as const) : ('archive' as const)
  const existing = plan.detection.workbench
  const base: WorkbenchFile = existing
    ? {
        ...existing,
        id,
        name,
        type: type ?? existing.type,
        bindings: [],
        publish: { uuidPerComponent: existing.publish.uuidPerComponent }
      }
    : {
        ...workbenchForRegistration(plan.detection, {
          id,
          name,
          workbenchVersion: deps.appVersion,
          type
        }),
        createdWith: { method, workbench: deps.appVersion },
        owner: await ownerFor(deps)
      }
  const identity = await deps.identity()
  if (!plan.componentId || !identity) return base
  const owner = base.owner ?? { name: identity.name, salt: newSalt(), accountKey: '' }
  const key = accountKey(owner.salt, identity.platformKey)
  return {
    ...base,
    owner: base.owner ?? { ...owner, accountKey: key },
    bindings: [
      { channel: 'pe', componentId: plan.componentId, accountKey: key, uuids: {}, keepUuids: true }
    ]
  }
}

/** 来自平台组件时把组件图标存为封面，随首次提交一起入库；下载失败只记日志。 */
async function withCover(
  deps: ProjectsDeps,
  plan: ArchivePlan,
  workbench: WorkbenchFile
): Promise<WorkbenchFile> {
  if (!plan.componentId) return workbench
  const cover = await platformCover(plan.root, plan.componentId, deps)
  if (!isOk(cover)) {
    deps.logger.warn('projects', `没有取到组件图标：${cover.message}`)
    return workbench
  }
  return { ...workbench, appearance: { ...workbench.appearance, cover: cover.value } }
}

/** 确认导入：移入资源库 projects/（目录名由项目名生成），删除解压目录。 */
export async function importArchive(
  deps: ProjectsDeps,
  index: IndexAccess,
  input: { plan: ArchivePlan; name: string; initGit: boolean; type: ProjectType | null }
): Promise<Result<{ entry: ProjectEntry; warning: string | null }>> {
  const workbench = await withCover(deps, input.plan, await workbenchFor(deps, { ...input, index }))
  const taken = new Set(await readdir(index.dirs.projects).catch(() => [] as string[]))
  const dir = safeDirName(input.name, taken)
  const path = join(index.dirs.projects, dir)
  try {
    await writeMarker(input.plan.root, workbench)
    await rename(input.plan.root, path)
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code ?? 'io'
    return fail('internal', `移入资源库失败（${reason}）`, {
      code: 'project_import_io',
      params: { reason }
    })
  } finally {
    await rm(input.plan.dir, { recursive: true, force: true })
  }
  const entry = newEntry(workbench, { kind: 'library', dir })
  await index.update((f) => ({ ...f, projects: [...f.projects, entry] }))
  const message = input.plan.componentId ? '从平台组件创建' : '导入自压缩包'
  const warning = input.initGit ? await initRepo(await deps.repo(), path, message) : null
  return ok({ entry, warning })
}
