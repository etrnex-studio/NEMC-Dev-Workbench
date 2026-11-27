/**
 * 重新生成一个包的 UUID（header 与各模块）：先算出要写的全部文件，任何一个 manifest 无法解析时都不写。
 * 本项目里依赖它的包与包列表随之改写；其他项目的依赖只在本机已没有包使用原 UUID、且经确认时改写。
 */
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  editPackUuids,
  renameDependency,
  serializeWorkbench,
  type WorkbenchFile
} from '@workbench/workspace-core'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { UuidPlanProject, UuidPlanView } from '../../../../shared/dto/projects'
import { entryPath, findEntry, type IndexAccess } from '../projects.index'
import { markerPath } from '../projects.marker'
import { planLists } from '../world/projects.packs'
import { hasPushSetting, resetPushUuids } from './projects.push-uuids'
import type { GraphNode } from '../relations/projects.relations'
import type { LoadedProject } from '../projects.view'
import { writeAll } from './projects.write-all'

interface FileWrite {
  /** 相对所在项目根的路径，给界面看。 */
  readonly rel: string
  readonly file: string
  readonly text: string
}

interface Rename {
  readonly from: string
  readonly to: string
}

/** 另一个项目里依赖原 UUID 的包（路径相对那个项目根）。 */
interface CrossRef {
  readonly id: string
  readonly name: string
  readonly paths: readonly string[]
}

export interface UuidPlan {
  readonly view: UuidPlanView
  readonly own: readonly FileWrite[]
  /** 本项目的新标记：推送的 UUID 设置已重置。 */
  readonly marker: WorkbenchFile
  readonly rename: Rename
  /** 可以改写的其他项目（本机已没有包使用原 UUID）；仍有包使用时为空。 */
  readonly refs: readonly CrossRef[]
}

const manifestRel = (path: string): string =>
  path === '.' ? 'manifest.json' : `${path}/manifest.json`

const manifestFile = (dir: string, path: string): string =>
  join(dir, ...path.split('/'), 'manifest.json')

const unreadable = (path: string) =>
  fail('invalid', `${path}/manifest.json 无法读取或没有 header`, {
    code: 'manifest_unreadable',
    params: { path }
  })

/** 依赖里的原 UUID 换成新的；读不到或无法解析时为 null，没有这条依赖时原样返回。 */
const renamed = (text: string | null, rename: Rename): string | null =>
  text === null ? null : renameDependency(text, rename.from, rename.to)

/** 本项目要写的文件：这个包的 manifest、依赖它的其他包、包列表（换了 UUID 的条目留在原位）。 */
async function ownPlan(
  project: LoadedProject,
  file: WorkbenchFile,
  path: string
): Promise<Result<Rename & { modules: number; writes: FileWrite[] }>> {
  const read = (p: string) => readFile(manifestFile(project.dir, p), 'utf8').catch(() => null)
  const rewrite = editPackUuids((await read(path)) ?? '', randomUUID)
  if (!rewrite) return unreadable(path)
  const rename = { from: rewrite.from, to: rewrite.to }
  const writes: FileWrite[] = [
    { rel: manifestRel(path), file: manifestFile(project.dir, path), text: rewrite.text }
  ]
  for (const pack of file.packs.filter((p) => p.path !== path)) {
    const text = await read(pack.path)
    const next = renamed(text, rename)
    if (next === null) return unreadable(pack.path)
    if (next !== text) {
      writes.push({
        rel: manifestRel(pack.path),
        file: manifestFile(project.dir, pack.path),
        text: next
      })
    }
  }
  const lists = await planLists(project, file, {
    renamed: new Map([[rename.from, rename.to]]),
    pending: new Map([[path, rewrite.text]])
  })
  if (!isOk(lists)) return lists
  return ok({ ...rename, modules: rewrite.modules, writes: [...writes, ...lists.value] })
}

/** 本机仍使用这个 UUID 的包（不含要换的这个包自己），以及其他项目中依赖它的包。 */
export function crossRefs(
  nodes: readonly GraphNode[],
  self: { readonly id: string; readonly path: string },
  uuid: string
): { holders: UuidPlanView['holders']; refs: CrossRef[] } {
  const holders = nodes.flatMap((n) =>
    n.packs
      .filter((p) => p.uuid === uuid && !(n.id === self.id && p.path === self.path))
      .map((p) => ({ project: n.name, path: p.path }))
  )
  const refs = nodes
    .filter((n) => n.id !== self.id)
    .map((n) => ({
      id: n.id,
      name: n.name,
      paths: n.packs.filter((p) => p.dependencies.some((d) => d.uuid === uuid)).map((p) => p.path)
    }))
    .filter((r) => r.paths.length > 0)
  return { holders, refs }
}

const refView = (r: CrossRef): UuidPlanProject => ({
  id: r.id,
  name: r.name,
  files: r.paths.map(manifestRel)
})

/** 算出计划：nodes 为本机全部可用的项目（含本项目），用来找其他项目的依赖与仍在使用原 UUID 的包。 */
export async function planRegenerate(
  project: LoadedProject,
  nodes: readonly GraphNode[],
  path: string
): Promise<Result<UuidPlan>> {
  const file = project.workbench
  if (!file) return fail('invalid', '项目标记不可用', { code: 'project_broken' })
  if (!file.packs.some((p) => p.path === path)) {
    return fail('invalid', '找不到这个包', { code: 'unknown_pack', params: { path } })
  }
  const own = await ownPlan(project, file, path)
  if (!isOk(own)) return own
  const { from, to, modules, writes } = own.value
  const { holders, refs } = crossRefs(nodes, { id: project.card.id, path }, from)
  const view: UuidPlanView = {
    path,
    name: project.packs.find((p) => p.path === path)?.name ?? path,
    uuid: from,
    modules,
    files: writes.map((w) => w.rel),
    resets: file.bindings.filter(hasPushSetting).length,
    others: holders.length ? [] : refs.map(refView),
    kept: holders.length ? refs.map(refView) : [],
    holders
  }
  const marker = resetPushUuids(file)
  return ok({ view, own: writes, marker, rename: { from, to }, refs: holders.length ? [] : refs })
}

/** 其他项目要写的 manifest；读不到或无法解析时返回失败，一个都不写。 */
async function crossWrites(
  index: IndexAccess,
  refs: readonly CrossRef[],
  rename: Rename
): Promise<Result<FileWrite[]>> {
  const registered = await index.read()
  const writes: FileWrite[] = []
  for (const ref of refs) {
    const entry = findEntry(registered, ref.id)
    if (!isOk(entry)) continue
    const dir = entryPath(entry.value, index.dirs)
    for (const path of ref.paths) {
      const text = await readFile(manifestFile(dir, path), 'utf8').catch(() => null)
      const next = renamed(text, rename)
      if (next === null) return unreadable(`${ref.name} · ${path}`)
      if (next !== text)
        writes.push({ rel: manifestRel(path), file: manifestFile(dir, path), text: next })
    }
  }
  return ok(writes)
}

/** 按计划写入本项目的文件与标记，以及 confirmed 中可以改写的其他项目；全部算好之后再写。 */
export async function applyRegenerate(
  index: IndexAccess,
  project: LoadedProject,
  input: { readonly plan: UuidPlan; readonly confirmed: readonly string[] }
): Promise<Result<{ files: number }>> {
  const { plan } = input
  const chosen = plan.refs.filter((r) => input.confirmed.includes(r.id))
  const others = await crossWrites(index, chosen, plan.rename)
  if (!isOk(others)) return others
  const writes = [...plan.own, ...others.value]
  const marker = { file: markerPath(project.dir), text: serializeWorkbench(plan.marker) }
  const written = await writeAll([...writes, marker])
  return isOk(written) ? ok({ files: writes.length }) : written
}
