/** 项目服务各组操作共用的上下文：资源库索引、文件读取、登记与导入计划、最近一次扫描。 */
import { createNodeFileSystem, type FileSystemPort } from '@workbench/workspace-core'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ProjectCard, ProjectDetail } from '../../../shared/dto/projects'
import { createArchivePlans } from './create/projects.archive'
import { createIndexAccess, entryPath, findEntry, type IndexAccess } from './projects.index'
import type { ScanCache } from './create/projects.mcstudio'
import type { ProjectsDeps } from './projects.ports'
import { createPushPlans } from './packaging/projects.platform'
import { createPlans } from './create/projects.register'
import {
  prerequisiteClosure,
  prerequisitesOf,
  projectRelations,
  type GraphNode
} from './relations/projects.relations'
import type { ProjectEntry } from './projects.schema'
import {
  detailOf,
  loadProject,
  packViews,
  readWorkbench,
  type LoadedProject,
  type ViewContext
} from './projects.view'

/** 依次处理，最多同时 limit 个（每个项目要读文件并运行 git status）。 */
async function mapLimited<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i] as T)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

export interface Core {
  readonly deps: ProjectsDeps
  readonly fs: FileSystemPort
  readonly plans: ReturnType<typeof createPlans>
  readonly archives: ReturnType<typeof createArchivePlans>
  /** 新建组件推送时的 UUID 设置，关联时取出。 */
  readonly pushPlans: ReturnType<typeof createPushPlans>
  /** 正在进行的克隆；界面取消时中止。 */
  cloning: AbortController | null
  readonly cache: ScanCache
  withIndex<T>(fn: (index: IndexAccess) => Promise<Result<T>>): Promise<Result<T>>
  /**
   * 同一项目的读改写一个接一个执行（标记的修改、推送打包时记录 UUID）：
   * 两个操作同时读到旧标记再各自写回时，后写的会丢掉先写的改动。
   */
  serial<T>(id: string, task: () => Promise<T>): Promise<T>
  cardOf(index: IndexAccess, entry: ProjectEntry): Promise<ProjectCard>
  loaded(index: IndexAccess, id: string): Promise<Result<LoadedProject>>
  /** 目录与标记都可用的项目；不可用时给出说明。 */
  usable(index: IndexAccess, id: string): Promise<Result<LoadedProject>>
  /** 对可用的项目执行一次修改，成功后返回最新的详情（不记为一次打开）。 */
  mutate(
    id: string,
    run: (project: LoadedProject, index: IndexAccess) => Promise<Result<null>>
  ): Promise<Result<ProjectDetail>>
  /** touch 为 true 时记为一次打开（更新 openedAt）。 */
  detail(index: IndexAccess, id: string, touch?: boolean): Promise<Result<ProjectDetail>>
  /** 全部项目，每次最多同时加载 4 个。 */
  all(index: IndexAccess): Promise<LoadedProject[]>
  cards(index: IndexAccess): Promise<ProjectCard[]>
  /** 只读标记与 manifest 的轻量列表，用于计算前置关系。 */
  graph(index: IndexAccess): Promise<GraphNode[]>
}

/** 一个项目在关系图中的节点；目录或标记不可用时为 null。 */
async function nodeOf(entry: ProjectEntry, ctx: ViewContext): Promise<GraphNode | null> {
  const dir = entryPath(entry, ctx.dirs)
  const workbench = await readWorkbench(ctx.fs, dir)
  if (!workbench || workbench.id.toUpperCase() !== entry.id.toUpperCase()) return null
  const packs = await packViews(ctx.fs, dir, workbench)
  return { id: entry.id, name: workbench.name, packs, relations: workbench.relations }
}

/** 项目详情：仓库、绑定、前置（含缺失）与开发测试一起装载的前置；touch 时记为一次打开。 */
async function detailFor(
  core: Core,
  input: { index: IndexAccess; id: string; touch: boolean; ctx: ViewContext }
): Promise<Result<ProjectDetail>> {
  const { deps } = core
  const { index, id } = input
  const project = await core.loaded(index, id)
  if (!isOk(project)) return project
  const githubCheck = deps.github.signedIn
    ? deps.github.signedIn()
    : deps.github.token().then((t) => t !== null)
  const [identity, nodes, githubSignedIn, editor] = await Promise.all([
    deps.identity(),
    core.graph(index),
    githubCheck,
    deps.editor.find()
  ])
  const graph = projectRelations(nodes)
  if (input.touch) {
    await index.update((f) => ({
      ...f,
      projects: f.projects.map((p) => (p.id === id ? { ...p, openedAt: Date.now() } : p))
    }))
  }
  return ok(
    await detailOf(project.value, {
      ...input.ctx,
      platformKey: identity?.platformKey ?? null,
      githubSignedIn,
      editorAvailable: editor !== null,
      prerequisites: prerequisitesOf(id, nodes, graph),
      testWith: prerequisiteClosure(id, graph.relations)
    })
  )
}

/** 按键排队：同一个键的任务一个接一个，前一个失败也不影响后一个；队尾在没有新任务时清掉。 */
function createSerial(): Core['serial'] {
  const queues = new Map<string, Promise<unknown>>()
  return (id, task) => {
    const next = (queues.get(id) ?? Promise.resolve()).catch(() => undefined).then(task)
    const tail = next.catch(() => undefined)
    queues.set(id, tail)
    void tail.then(() => {
      if (queues.get(id) === tail) queues.delete(id)
    })
    return next
  }
}

export function createCore(deps: ProjectsDeps): Core {
  const fs = createNodeFileSystem()
  const openIndex = createIndexAccess(deps)
  const ctxFor = async (index: IndexAccess): Promise<ViewContext> => ({
    fs,
    repo: await deps.repo(),
    dirs: index.dirs,
    images: deps.images
  })
  const core: Core = {
    deps,
    fs,
    plans: createPlans(),
    archives: createArchivePlans(),
    pushPlans: createPushPlans(),
    cloning: null,
    cache: { works: new Map() },
    async withIndex(fn) {
      const index = await openIndex()
      return isOk(index) ? fn(index.value) : index
    },
    serial: createSerial(),
    cardOf: async (index, entry) => (await loadProject(entry, await ctxFor(index))).card,
    async all(index) {
      const ctx = await ctxFor(index)
      return mapLimited((await index.read()).projects, 4, (e) => loadProject(e, ctx))
    },
    cards: async (index) => (await core.all(index)).map((p) => p.card),
    async graph(index) {
      const ctx = await ctxFor(index)
      const nodes = await mapLimited((await index.read()).projects, 8, (e) => nodeOf(e, ctx))
      return nodes.filter((n): n is GraphNode => n !== null)
    },
    async loaded(index, id) {
      const entry = findEntry(await index.read(), id)
      return isOk(entry) ? ok(await loadProject(entry.value, await ctxFor(index))) : entry
    },
    detail: async (index, id, touch = true) =>
      detailFor(core, { index, id, touch, ctx: await ctxFor(index) }),
    async usable(index, id) {
      const project = await core.loaded(index, id)
      return isOk(project) && !project.value.workbench
        ? fail('invalid', '项目目录或标记不可用，请先处理', { code: 'project_broken' })
        : project
    },
    mutate: (id, run) =>
      core.serial(id, () =>
        core.withIndex(async (index) => {
          const project = await core.usable(index, id)
          if (!isOk(project)) return project
          const done = await run(project.value, index)
          if (!isOk(done)) return done
          deps.publishChanged?.({ projectId: id })
          return core.detail(index, id, false)
        })
      )
  }
  return core
}
