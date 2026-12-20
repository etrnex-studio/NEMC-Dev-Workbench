/**
 * 导入压缩包（.mcaddon / .mcpack / .mcworld / .zip）与从平台组件创建：先解压到 tmp/ 识别并给出计划，
 * 确认后忠实移入资源库、写入标记、按需初始化仓库并登记；来自平台组件时同时关联该组件。
 */
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rm } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve } from 'node:path'
import {
  diagnosticMessages,
  isIgnoredStructureDir,
  loadBedrockProject,
  resolveContentRoot,
  safeDirName,
  workbenchForRegistration,
  type BedrockProject,
  type FileSystemPort,
  type WorkbenchFile
} from '@workbench/workspace-core'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ArchivePlanView, ProjectType } from '../../../../shared/dto/projects'
import { extractZip, zipBudget, type ZipBudget } from '../../../infra/zip-archive'
import { idFor, initRepo, newEntry, ownerFor } from './projects.create'
import type { IndexAccess } from '../projects.index'
import { platformAppearance } from '../info/projects.appearance'
import { writeMarker } from '../projects.marker'
import { accountKey, newSalt } from '../packaging/projects.owner'
import type { ProjectsDeps } from '../projects.ports'
import type { ProjectEntry } from '../projects.schema'
import { detectedPackView } from '../projects.view'

export interface ArchivePlan {
  /** tmp/ 下的解压目录；确认或过期后删除。 */
  readonly dir: string
  /** 项目内容所在的目录（仅剥离纯外层包装壳或唯一世界顶层目录，忠实保留包结构）。 */
  readonly root: string
  readonly fileName: string
  readonly project: BedrockProject
  readonly componentId: string | null
  readonly at: number
}

const PLAN_TTL_MS = 30 * 60_000
const NESTED = /\.(mcpack|mcworld|mctemplate)$/i
const MAX_NESTED_DEPTH = 3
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

function safeNestedDest(root: string, name: string): string | null {
  const stem = basename(name, extname(name))
  if (!stem || stem === '.' || stem === '..' || /[\\/]/.test(stem)) return null
  const target = resolve(root, stem)
  const rel = relative(resolve(root), target)
  if (!rel || rel === '..' || rel.startsWith('..') || isAbsolute(rel)) return null
  return target
}

/** 受控深度展开嵌套的 .mcpack / .mcworld / .mctemplate，共享同一份额度；不重排解压后的目录。 */
async function expandNestedArchives(
  dir: string,
  budget: ZipBudget,
  depth: number
): Promise<Result<number>> {
  if (depth >= MAX_NESTED_DEPTH) return ok(0)
  let expanded = 0
  const items = await readdir(dir, { withFileTypes: true })
  for (const item of items) {
    if (item.isDirectory()) {
      if (isIgnoredStructureDir(item.name)) continue
      const sub = await expandNestedArchives(join(dir, item.name), budget, depth + 1)
      if (!isOk(sub)) return sub
      expanded += sub.value
      continue
    }
    if (!item.isFile() || !NESTED.test(item.name)) continue
    const target = safeNestedDest(dir, item.name)
    if (!target) {
      return fail('invalid', `嵌套压缩包名称无效：${item.name}`, { code: 'bad_archive' })
    }
    const source = join(dir, item.name)
    const inner = await extractZip(source, target, budget)
    if (!isOk(inner)) return inner
    await rm(source, { force: true })
    expanded += 1
    const deeper = await expandNestedArchives(target, budget, depth + 1)
    if (!isOk(deeper)) return deeper
    expanded += deeper.value
  }
  return ok(expanded)
}

/** 解压并定位内容根；嵌套的 .mcpack / .mcworld / .mctemplate 展开后再次判定纯外壳。 */
async function unpack(file: string, dest: string, fs: FileSystemPort): Promise<Result<string>> {
  const budget = zipBudget()
  const done = await extractZip(file, dest, budget)
  if (!isOk(done)) return done
  let root = await resolveContentRoot(dest, fs)
  const expanded = await expandNestedArchives(root, budget, 0)
  if (!isOk(expanded)) return expanded
  if (expanded.value > 0) root = await resolveContentRoot(root, fs)
  return ok(root)
}

function planView(planId: string, plan: ArchivePlan): ArchivePlanView {
  const { project } = plan
  return {
    planId,
    fileName: plan.fileName,
    name:
      project.markers.workbench?.name ??
      (project.markers.mcstudio?.name || null) ??
      project.world?.levelName ??
      project.packs[0]?.name ??
      basename(plan.fileName, extname(plan.fileName)),
    type: project.type,
    packs: project.packs.map(detectedPackView),
    hasWorld: project.world !== null,
    worldName: project.world?.levelName ?? null,
    componentId: plan.componentId,
    warnings: diagnosticMessages(project.diagnostics)
  }
}

/** 解压到 tmp/archive-*，按标准项目结构识别；失败时删除解压目录。 */
export async function planArchive(
  ctx: { fs: FileSystemPort; tmp: string; plans: ReturnType<typeof createArchivePlans> },
  input: { file: string; componentId: string | null; fileName?: string }
): Promise<Result<ArchivePlanView>> {
  const dir = join(ctx.tmp, `archive-${randomUUID()}`)
  await mkdir(dir, { recursive: true })
  const root = await unpack(input.file, dir, ctx.fs)
  const project = isOk(root) ? await loadBedrockProject(root.value, ctx.fs) : null
  const usable =
    project !== null &&
    project.kind !== 'none' &&
    project.type !== null &&
    (project.packs.length > 0 || project.world !== null)
  if (!isOk(root) || !usable) {
    await rm(dir, { recursive: true, force: true })
    if (!isOk(root)) return root
    const reason =
      (project ? diagnosticMessages(project.diagnostics).join('；') : '') ||
      '压缩包中没有找到基岩版的包'
    return fail('invalid', reason, { code: 'not_a_project' })
  }
  const plan: ArchivePlan = {
    dir,
    root: root.value,
    fileName: input.fileName ?? basename(input.file),
    project,
    componentId: input.componentId,
    at: Date.now()
  }
  return ok(planView(ctx.plans.put(plan), plan))
}

/** 来自平台组件且当前已登录时补充归属与组件绑定。 */
async function attachPlatformBinding(
  deps: ProjectsDeps,
  base: WorkbenchFile,
  componentId: string | null
): Promise<WorkbenchFile> {
  const identity = await deps.identity()
  if (!componentId || !identity) return base
  const owner = base.owner ?? { name: identity.name, salt: newSalt(), accountKey: '' }
  const key = accountKey(owner.salt, identity.platformKey)
  return {
    ...base,
    owner: base.owner ?? { ...owner, accountKey: key },
    bindings: [{ channel: 'pe', componentId, accountKey: key, uuids: {}, keepUuids: true }]
  }
}

/** 标记文件：压缩包里已有工作台标记时沿用（不带绑定）；来自平台组件时写入当前账号的绑定。 */
async function workbenchFor(
  deps: ProjectsDeps,
  input: { index: IndexAccess; plan: ArchivePlan; name: string; type: ProjectType | null }
): Promise<WorkbenchFile> {
  const { plan, name } = input
  const type = input.type ?? undefined
  const existing = plan.project.markers.workbench
  const id = await idFor(input.index, existing)
  const method = plan.componentId ? ('platform' as const) : ('archive' as const)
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
        ...workbenchForRegistration(plan.project, {
          id,
          name,
          workbenchVersion: deps.appVersion,
          type
        }),
        createdWith: { method, workbench: deps.appVersion },
        owner: await ownerFor(deps)
      }
  return attachPlatformBinding(deps, base, plan.componentId)
}

/** 来自平台组件时把组件图标存为封面、首张轮播图存为背景，随首次提交一起入库；缺图或失败只记日志。 */
async function withPlatformAppearance(
  deps: ProjectsDeps,
  plan: ArchivePlan,
  workbench: WorkbenchFile
): Promise<WorkbenchFile> {
  if (!plan.componentId) return workbench
  const { appearance, warnings } = await platformAppearance(plan.root, plan.componentId, deps)
  for (const warning of warnings) deps.logger.warn('projects', warning)
  if (!appearance.cover && !appearance.background) return workbench
  return { ...workbench, appearance: { ...workbench.appearance, ...appearance } }
}

/** 确认导入：忠实移入资源库 projects/（目录名由项目名生成），删除解压目录。 */
export async function importArchive(
  deps: ProjectsDeps,
  index: IndexAccess,
  input: { plan: ArchivePlan; name: string; initGit: boolean; type: ProjectType | null }
): Promise<Result<{ entry: ProjectEntry; warning: string | null }>> {
  const workbench = await withPlatformAppearance(
    deps,
    input.plan,
    await workbenchFor(deps, { ...input, index })
  )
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
