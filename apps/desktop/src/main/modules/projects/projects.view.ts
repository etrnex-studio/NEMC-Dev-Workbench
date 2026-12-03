import { join, resolve } from 'node:path'
import {
  checkProject,
  isWorldType,
  parseWorkbench,
  readManifest,
  type FileSystemPort,
  type Manifest,
  type WorkbenchFile
} from '@workbench/workspace-core'
import { isOk } from '@workbench/shared'
import type {
  ProjectBindingView,
  ProjectCard,
  ProjectDetail,
  ProjectPackView,
  ProjectPrerequisiteView,
  WorldInfoView
} from '../../../shared/dto/projects'
import { presetFor, readAppearance, type AppearanceRead } from './info/projects.appearance'
import { projectModifiedAt } from './info/projects.assets'
import { entryPath, samePath, type LibraryDirs } from './projects.index'
import { markerPath } from './projects.marker'
import { ownedBy } from './packaging/projects.owner'
import { hasPushSetting } from './packaging/projects.push-uuids'
import { worldInfo } from './world/projects.world'
import type { ImagePort, RepoPort, RepoStatusView } from './projects.ports'
import type { ProjectEntry } from './projects.schema'

export interface ViewContext {
  readonly fs: FileSystemPort
  readonly repo: RepoPort | null
  readonly dirs: LibraryDirs
  readonly images: ImagePort
}

const versionText = (v: readonly number[]): string => (v.length ? v.join('.') : '0.0.0')

export async function readWorkbench(
  fs: FileSystemPort,
  dir: string
): Promise<WorkbenchFile | null> {
  const text = await fs.readText(markerPath(dir))
  if (text === null) return null
  const parsed = parseWorkbench(text)
  return isOk(parsed) ? parsed.value : null
}

/** 各包的 manifest 摘要；manifest 缺失或无法解析的包照样列出，版本为 0.0.0。 */
export async function packViews(
  fs: FileSystemPort,
  dir: string,
  workbench: WorkbenchFile
): Promise<ProjectPackView[]> {
  return Promise.all(
    workbench.packs.map(async (pack) =>
      packView(pack, readManifest((await fs.readText(join(dir, pack.path, 'manifest.json'))) ?? ''))
    )
  )
}

function packView(
  pack: WorkbenchFile['packs'][number],
  manifest: Manifest | null
): ProjectPackView {
  const base = { path: pack.path, kind: pack.kind }
  if (!manifest) return detectedPackView({ ...base, name: pack.path, uuid: '', version: [] })
  const { header } = manifest
  return {
    ...base,
    name: header.name || pack.path,
    description: header.description,
    uuid: header.uuid,
    version: versionText(header.version),
    minEngine: header.minEngineVersion.join('.'),
    dependencies: manifest.dependencies.map((d) => ({
      uuid: d.uuid,
      version: versionText(d.version)
    }))
  }
}

/** 识别到、但还没有登记的包（登记与导入的计划）：展示 manifest header 的基本信息。 */
export const detectedPackView = (p: {
  readonly path: string
  readonly kind: ProjectPackView['kind']
  readonly name: string
  readonly description?: string
  readonly uuid: string
  readonly version: readonly number[]
  readonly minEngineVersion?: readonly number[]
}): ProjectPackView => ({
  path: p.path,
  kind: p.kind,
  name: p.name,
  description: p.description ?? '',
  uuid: p.uuid,
  version: versionText(p.version),
  minEngine: p.minEngineVersion?.length ? p.minEngineVersion.join('.') : '',
  dependencies: []
})

function brokenCard(entry: ProjectEntry, dir: string, health: ProjectCard['health']): ProjectCard {
  return {
    id: entry.id,
    name: entry.name,
    description: '',
    type: entry.type,
    location: entry.location.kind,
    path: dir,
    health,
    packCount: 0,
    version: null,
    tags: [],
    bindingCount: 0,
    componentIds: [],
    packKinds: [],
    iconUrl: '',
    coverPreset: presetFor(entry.id),
    backgroundUrl: '',
    appearance: { cover: 'auto', background: 'cover', hasPackIcon: false },
    git: null,
    modifiedAt: null,
    addedAt: entry.addedAt,
    openedAt: entry.openedAt
  }
}

/** 仓库根目录不是项目目录时，项目位于上层仓库中。 */
export const isNested = (root: string | null, dir: string): boolean =>
  root !== null && !samePath(resolve(root), resolve(dir))

function gitSummary(git: RepoStatusView | null, dir: string): ProjectCard['git'] {
  if (!git) return null
  return {
    isRepo: git.isRepo,
    branch: git.branch,
    changes: git.changes,
    nested: git.isRepo && isNested(git.root, dir)
  }
}

const kindsOf = (packs: readonly ProjectPackView[]): ('behavior' | 'resource')[] => [
  ...new Set(packs.map((p) => p.kind))
]

export interface LoadedProject {
  readonly card: ProjectCard
  readonly dir: string
  readonly workbench: WorkbenchFile | null
  readonly packs: readonly ProjectPackView[]
  /** 加载时取得的仓库状态，详情页直接复用。 */
  readonly status: RepoStatusView | null
}

export async function loadProject(entry: ProjectEntry, ctx: ViewContext): Promise<LoadedProject> {
  const dir = entryPath(entry, ctx.dirs)
  const health = await checkProject({ dir, expectedId: entry.id }, ctx.fs)
  const workbench = health === 'ok' ? await readWorkbench(ctx.fs, dir) : null
  if (!workbench) {
    const card = brokenCard(entry, dir, health === 'ok' ? 'missing_marker' : health)
    return { card, dir, workbench: null, packs: [], status: null }
  }
  const packPaths = workbench.packs.map((p) => p.path)
  const [packs, status, looks, modifiedAt] = await Promise.all([
    packViews(ctx.fs, dir, workbench),
    ctx.repo ? ctx.repo.status(dir) : Promise.resolve(null),
    readAppearance(dir, workbench, ctx.images),
    projectModifiedAt(dir, packPaths)
  ])
  const git = status && isOk(status) ? status.value : null
  const card = cardFor({ entry, dir, workbench, packs, git, looks, modifiedAt })
  return { card, dir, workbench, packs, status: git }
}

function cardFor(input: {
  entry: ProjectEntry
  dir: string
  workbench: WorkbenchFile
  packs: readonly ProjectPackView[]
  git: RepoStatusView | null
  looks: AppearanceRead
  modifiedAt: number | null
}): ProjectCard {
  const { workbench, packs, git } = input
  return {
    ...brokenCard(input.entry, input.dir, 'ok'),
    name: workbench.name,
    description: workbench.description,
    type: workbench.type,
    packCount: packs.length,
    version: packs[0]?.version ?? null,
    tags: workbench.tags,
    bindingCount: workbench.bindings.length,
    componentIds: workbench.bindings.map((b) => b.componentId),
    packKinds: kindsOf(packs),
    ...input.looks,
    modifiedAt: Math.max(input.modifiedAt ?? 0, git?.lastCommit?.at ?? 0) || null,
    git: gitSummary(git, input.dir)
  }
}

function bindingViews(workbench: WorkbenchFile, platformKey: string | null): ProjectBindingView[] {
  const mine = (key: string) => ownedBy(workbench.owner, key, platformKey)
  const uuids = (b: WorkbenchFile['bindings'][number]): ProjectBindingView['uuids'] =>
    b.keepUuids ? 'source' : Object.keys(b.uuids).length ? 'mapped' : 'unset'
  return workbench.bindings.map((b) => ({
    channel: b.channel,
    componentId: b.componentId,
    mine: mine(b.accountKey),
    uuids: uuids(b)
  }))
}

/** 推送的 UUID 设置被重置后，按组件改写时还有组件没有重新选择。 */
const pendingReset = ({ publish, bindings }: WorkbenchFile): boolean =>
  publish.uuidsReset === true &&
  publish.uuidPerComponent &&
  bindings.some((b) => !hasPushSetting(b))

/** 世界信息只给地图与联机大厅。 */
const worldOf = (loaded: LoadedProject): Promise<WorldInfoView | null> =>
  loaded.workbench && isWorldType(loaded.workbench.type)
    ? worldInfo(loaded.dir, loaded.packs)
    : Promise.resolve(null)

export async function detailOf(
  loaded: LoadedProject,
  ctx: ViewContext & {
    platformKey: string | null
    githubSignedIn: boolean
    editorAvailable: boolean
    prerequisites: readonly ProjectPrerequisiteView[]
    testWith: readonly string[]
  }
): Promise<ProjectDetail> {
  const status = loaded.workbench ? (loaded.status ?? null) : null
  const gitDetail = status && {
    ...status,
    nested: status.isRepo && isNested(status.root, loaded.dir)
  }
  return {
    ...loaded.card,
    packs: loaded.packs,
    gitDetail,
    bindings: loaded.workbench ? bindingViews(loaded.workbench, ctx.platformKey) : [],
    editorAvailable: ctx.editorAvailable,
    prerequisites: ctx.prerequisites,
    testWith: ctx.testWith,
    uuidPerComponent: loaded.workbench?.publish.uuidPerComponent ?? true,
    uuidsReset: loaded.workbench ? pendingReset(loaded.workbench) : false,
    world: await worldOf(loaded),
    canPublishGithub:
      ctx.githubSignedIn && gitDetail !== null && gitDetail.isRepo && !gitDetail.remote
  }
}
