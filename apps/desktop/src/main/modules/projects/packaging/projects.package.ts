/**
 * 打包：导出经系统对话框选择位置；推送打到资源库的 tmp/，按组件的 UUID 设置只改写副本。
 * UUID 规则见 docs/architecture/project-management.md §14。
 */
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  buildPackage,
  createNodeFileSystem,
  findWorld,
  planUuidMap,
  readManifest,
  sameUuids,
  sourceUuidsOf,
  type Manifest,
  type WorkbenchBinding,
  type WorkbenchFile,
  type WorkbenchPack
} from '@workbench/workspace-core'
import { fail, isOk, ok, PROJECT_KINDS, type ProjectType, type Result } from '@workbench/shared'
import type { ExportFormat } from '../../../../shared/dto/projects'
import { writeMarker } from '../projects.marker'
import type { ProjectsDeps } from '../projects.ports'
import { recordSourceUuids, resetPushUuids } from './projects.push-uuids'
import type { LoadedProject } from '../projects.view'

/** 文件名里不能出现的字符换成下划线。 */
const fileSafe = (name: string): string =>
  name.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'project'

/** 打包要用的项目内容：类型、包与世界目录（世界类项目）。 */
async function contentOf(project: LoadedProject, file: WorkbenchFile) {
  const world = await findWorld(project.dir, createNodeFileSystem())
  return { dir: project.dir, type: file.type, packs: file.packs, world }
}

const ready = (project: LoadedProject): Result<WorkbenchFile> =>
  project.workbench
    ? ok(project.workbench)
    : fail('invalid', '项目目录或标记不可用，请先处理', { code: 'project_broken' })

export async function exportProject(
  deps: Pick<ProjectsDeps, 'chooseSave' | 'logger'>,
  project: LoadedProject,
  format: ExportFormat
): Promise<Result<{ path: string; bytes: number }>> {
  const file = ready(project)
  if (!isOk(file)) return file
  if (!PROJECT_KINDS[file.value.type].exportFormats.includes(format)) {
    return fail('invalid', '这种项目不能导出为该格式', { code: 'bad_format' })
  }
  const base = `${fileSafe(project.card.name)}_${project.card.version ?? '1.0.0'}`
  const path = await deps.chooseSave({
    title: 'exportProject',
    defaultName: `${base}.${format}`,
    extensions: [format]
  })
  if (!isOk(path)) return path
  // .mcworld 是游戏直接打开的世界文件，世界放在根部；zip 用于上传平台
  const built = await buildPackage({
    ...(await contentOf(project, file.value)),
    uuids: {},
    target: path.value,
    layout: format === 'zip' ? 'upload' : 'file'
  })
  if (!isOk(built)) return built
  deps.logger.info('projects', `已导出项目（${built.value.files} 个文件）`)
  return ok({ path: path.value, bytes: built.value.bytes })
}

/** 模拟审查用的上传包与打包时的项目内容。 */
export interface ReviewPackageInfo {
  readonly type: ProjectType
  readonly packs: readonly WorkbenchPack[]
  readonly world: string | null
  readonly files: number
  readonly bytes: number
}

/** 模拟审查：与推送相同的上传包（upload 布局），不改写 UUID，也不改动项目标记。 */
export async function packageForReview(
  project: LoadedProject,
  target: string,
  signal?: AbortSignal
): Promise<Result<ReviewPackageInfo>> {
  const file = ready(project)
  if (!isOk(file)) return file
  const content = await contentOf(project, file.value)
  const built = await buildPackage({ ...content, uuids: {}, target, layout: 'upload', signal })
  if (!isOk(built)) return built
  return ok({ type: content.type, packs: content.packs, world: content.world, ...built.value })
}

/** 各包的 manifest；缺失或无法解析的跳过。 */
export async function readManifests(
  dir: string,
  packs: readonly { readonly path: string }[]
): Promise<Manifest[]> {
  const out: Manifest[] = []
  for (const pack of packs) {
    const file = join(dir, ...pack.path.split('/'), 'manifest.json')
    const manifest = readManifest(await readFile(file, 'utf8').catch(() => ''))
    if (manifest) out.push(manifest)
  }
  return out
}

export const manifestsOf = (project: LoadedProject): Promise<Manifest[]> =>
  readManifests(project.dir, project.packs)

/** 新建组件时的 UUID 设置：还没有组件沿用源码 UUID 时沿用，否则生成新的一套；sourceUuids 为打包时的快照。 */
export interface PushPlan {
  readonly projectId: string
  readonly keepUuids: boolean
  readonly uuids: Record<string, string>
  readonly sourceUuids: readonly string[]
}

/** 前置项目在推送副本中的 UUID：取它第一个关联组件的设置。 */
function peerMap(peers: readonly LoadedProject[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const peer of peers) {
    const binding = peer.workbench?.bindings[0]
    if (binding && !binding.keepUuids) Object.assign(map, binding.uuids)
  }
  return map
}

interface PushContext {
  readonly tmp: string
  /** 本项目的前置（已登记的）。 */
  readonly peers: readonly LoadedProject[]
}

interface UuidPlan {
  readonly uuids: Record<string, string>
  readonly plan: PushPlan | null
  /** 要写回的标记；没有变化时就是传入的那个对象。 */
  readonly next: WorkbenchFile
}

/** 组件已关联时确定它的改写表（第一次推送时生成）并记下快照；新建组件时生成待定的设置。 */
function uuidPlan(
  file: WorkbenchFile,
  manifests: readonly Manifest[],
  componentId: string | null
): Result<UuidPlan> {
  if (!file.publish.uuidPerComponent) return ok({ uuids: {}, plan: null, next: file })
  const source = sourceUuidsOf(manifests)
  if (componentId === null) {
    const keepUuids = !file.bindings.some((b) => b.keepUuids)
    const uuids = keepUuids ? {} : planUuidMap(manifests, {}).map
    const plan = { projectId: file.id, keepUuids, uuids, sourceUuids: source }
    return ok({ uuids, plan, next: file })
  }
  const binding = file.bindings.find((b) => b.componentId === componentId)
  if (!binding) return fail('invalid', '这个组件没有关联到项目', { code: 'not_bound' })
  if (binding.keepUuids) return ok({ uuids: {}, plan: null, next: recordSourceUuids(file, source) })
  const planned = planUuidMap(manifests, binding.uuids)
  const base = planned.added
    ? {
        ...file,
        bindings: file.bindings.map((b): WorkbenchBinding =>
          b === binding ? { ...b, uuids: planned.map } : b
        )
      }
    : file
  return ok({ uuids: planned.map, plan: null, next: recordSourceUuids(base, source) })
}

/**
 * 源码 UUID 与确定推送方式时的快照不同（在工作台外改过）：各绑定回到第一次推送前的状态；
 * 按组件改写 UUID 时拒绝这次打包（push_uuids_reset），由界面提示重新选择。
 */
async function checkSourceUuids(
  project: LoadedProject,
  file: WorkbenchFile,
  manifests: readonly Manifest[]
): Promise<Result<WorkbenchFile>> {
  const snapshot = file.publish.sourceUuids
  if (!snapshot || sameUuids(snapshot, sourceUuidsOf(manifests))) return ok(file)
  const next = resetPushUuids(file)
  if (next === file) return ok(file)
  await writeMarker(project.dir, next)
  if (!file.publish.uuidPerComponent) return ok(next)
  return fail('invalid', '包的 UUID 有变化，推送的 UUID 设置已重置，请重新选择', {
    code: 'push_uuids_reset'
  })
}

export async function packageForPush(
  project: LoadedProject,
  componentId: string | null,
  ctx: PushContext
): Promise<Result<{ file: string; fileName: string; plan: PushPlan | null }>> {
  const file = ready(project)
  if (!isOk(file)) return file
  const manifests = await manifestsOf(project)
  const checked = await checkSourceUuids(project, file.value, manifests)
  if (!isOk(checked)) return checked
  const planned = uuidPlan(checked.value, manifests, componentId)
  if (!isOk(planned)) return planned
  if (planned.value.next !== checked.value) await writeMarker(project.dir, planned.value.next)
  const target = join(ctx.tmp, `push-${randomUUID()}.zip`)
  const built = await buildPackage({
    ...(await contentOf(project, file.value)),
    uuids: { ...peerMap(ctx.peers), ...planned.value.uuids },
    target,
    layout: 'upload'
  })
  if (!isOk(built)) return built
  const fileName = `${fileSafe(project.card.name)}_${project.card.version ?? '1.0.0'}.zip`
  return ok({ file: target, fileName, plan: planned.value.plan })
}
