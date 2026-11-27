import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  newProjectId,
  randomSeed,
  renderTemplate,
  safeDirName,
  serializeWorkbench,
  WORKBENCH_PATH,
  workbenchDefaults,
  type WorkbenchFile
} from '@workbench/workspace-core'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { CreateProjectInput } from '../../../../shared/dto/projects'
import type { IndexAccess } from '../projects.index'
import { accountKey, newSalt } from '../packaging/projects.owner'
import type { ProjectsDeps, RepoPort } from '../projects.ports'
import type { ProjectEntry } from '../projects.schema'

/** 资源库 projects/ 下已占用的目录名（不区分大小写的比较由 safeDirName 完成）。 */
async function takenDirs(projectsDir: string): Promise<Set<string>> {
  const names = await readdir(projectsDir).catch(() => [] as string[])
  return new Set(names)
}

/**
 * 导入项目的 ID：标记中已有 ID 时沿用（跨电脑的前置关系按 ID 对应）；本机已登记同一 ID 的项目时
 * （同一项目的又一份副本）换一个新 ID，保证索引中不重复。
 */
export async function idFor(index: IndexAccess, marker: WorkbenchFile | null): Promise<string> {
  if (!marker) return newProjectId()
  const { projects } = await index.read()
  return projects.some((p) => p.id === marker.id) ? newProjectId() : marker.id
}

/** 新项目的归属：已登录平台账号时写入 owner（加盐的账号键），否则留空，之后可以认领。 */
export async function ownerFor(deps: ProjectsDeps): Promise<WorkbenchFile['owner']> {
  const identity = await deps.identity()
  if (!identity) return undefined
  const salt = newSalt()
  return { name: identity.name, salt, accountKey: accountKey(salt, identity.platformKey) }
}

/** 在 tmp/ 中准备好再整体改名移入 projects/，失败时删除临时目录，不留下半个项目。 */
export async function stageAndMove(
  index: IndexAccess,
  name: string,
  prepare: (staging: string) => Promise<Result<null>>
): Promise<Result<{ dir: string; path: string }>> {
  const staging = join(index.dirs.tmp, randomUUID())
  await mkdir(staging, { recursive: true })
  try {
    const prepared = await prepare(staging)
    if (!isOk(prepared)) return prepared
    const dir = safeDirName(name, await takenDirs(index.dirs.projects))
    const path = join(index.dirs.projects, dir)
    await rename(staging, path)
    return ok({ dir, path })
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? 'io'
    return fail('internal', `写入项目文件失败（${code}）`, {
      code: 'project_io',
      params: { reason: code }
    })
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

/** 初始化仓库并提交全部文件；没有提交身份时保留仓库、跳过提交并返回提示。 */
export async function initRepo(
  repo: RepoPort | null,
  dir: string,
  message: string
): Promise<string | null> {
  if (!repo) return null
  const status = await repo.status(dir)
  if (!(isOk(status) && status.value.isRepo)) {
    const init = await repo.init(dir)
    if (!isOk(init)) return init.message
  }
  const committed = await repo.commitAll(dir, message)
  return isOk(committed) || committed.code === 'git_clean' ? null : committed.message
}

export function newEntry(file: WorkbenchFile, location: ProjectEntry['location']): ProjectEntry {
  return {
    id: file.id,
    location,
    name: file.name,
    type: file.type,
    addedAt: Date.now(),
    openedAt: null
  }
}

async function writeFiles(
  root: string,
  files: readonly { path: string; content: string | Uint8Array }[]
): Promise<void> {
  for (const file of files) {
    const target = join(root, ...file.path.split('/'))
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, file.content)
  }
}

/** 从模板新建：渲染文件、写标记、移入资源库、初始化仓库、登记。 */
export async function createFromTemplate(
  deps: ProjectsDeps,
  index: IndexAccess,
  input: CreateProjectInput
): Promise<Result<{ entry: ProjectEntry; warning: string | null }>> {
  const world = input.world ? { ...input.world, seed: input.world.seed ?? randomSeed() } : undefined
  const rendered = renderTemplate({ ...input, world, uuid: () => randomUUID() })
  if (!isOk(rendered)) return rendered
  const workbench: WorkbenchFile = {
    version: 1,
    id: newProjectId(),
    name: input.name,
    description: input.description,
    type: input.type,
    packs: rendered.value.packs,
    tags: [],
    createdWith: { method: 'template', template: 'blank', workbench: deps.appVersion },
    owner: await ownerFor(deps),
    bindings: [],
    ...workbenchDefaults()
  }
  const files = [
    ...rendered.value.files,
    { path: WORKBENCH_PATH, content: serializeWorkbench(workbench) }
  ]
  const moved = await stageAndMove(index, input.name, async (staging) => {
    await writeFiles(staging, files)
    return ok(null)
  })
  if (!isOk(moved)) return moved
  const entry = newEntry(workbench, { kind: 'library', dir: moved.value.dir })
  await index.update((f) => ({ ...f, projects: [...f.projects, entry] }))
  const warning = input.initGit
    ? await initRepo(await deps.repo(), moved.value.path, '初始化项目')
    : null
  return ok({ entry, warning })
}
