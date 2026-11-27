/**
 * 在工作台中添加或移除前置：关联记在 .mcwb（对方的项目 ID、名称与仓库地址），
 * 同时把对方包的 UUID 写进本项目各包 manifest 的 dependencies（移除时一并删掉）。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { editDependencies, type WorkbenchRelation } from '@workbench/workspace-core'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { ProjectPackView, ProjectRelationView } from '../../../../shared/dto/projects'
import { writeMarker } from '../projects.marker'
import { wouldCycle } from './projects.relations'
import type { LoadedProject } from '../projects.view'

const version = (text: string): number[] => text.split('.').map((n) => Number(n) || 0)

/** 仓库地址只保留 https，并去掉其中可能带的账号与令牌。 */
function publicRepo(remote: string | null | undefined): string | undefined {
  if (!remote) return undefined
  try {
    const url = new URL(remote)
    if (url.protocol !== 'https:') return undefined
    url.username = ''
    url.password = ''
    return url.toString()
  } catch {
    return undefined
  }
}

/** 本项目的一个包依赖对方哪些包：同类优先；对方没有同类的包时依赖对方全部的包。 */
function targetsFor(pack: ProjectPackView, target: readonly ProjectPackView[]): ProjectPackView[] {
  const same = target.filter((p) => p.kind === pack.kind && p.uuid)
  return same.length ? same : target.filter((p) => p.uuid)
}

async function rewriteManifests(
  project: LoadedProject,
  change: (pack: ProjectPackView) => Parameters<typeof editDependencies>[1]
): Promise<Result<null>> {
  for (const pack of project.packs) {
    const file = join(project.dir, ...pack.path.split('/'), 'manifest.json')
    let text: string
    try {
      text = await readFile(file, 'utf8')
    } catch {
      // 缺少 manifest 的包没有依赖可改
      continue
    }
    const next = editDependencies(text, change(pack))
    if (next === null) {
      return fail('invalid', `${pack.path} 的 manifest.json 无法解析`, {
        code: 'bad_manifest',
        params: { path: pack.path }
      })
    }
    if (next !== text) await writeFile(file, next, 'utf8')
  }
  return ok(null)
}

export async function addPrerequisite(
  project: LoadedProject,
  target: LoadedProject,
  relations: readonly ProjectRelationView[]
): Promise<Result<null>> {
  const file = project.workbench
  if (!file || !target.workbench) {
    return fail('invalid', '项目目录或标记不可用，请先处理', { code: 'project_broken' })
  }
  const id = project.card.id
  if (wouldCycle(id, target.card.id, relations)) {
    return fail('invalid', '会形成循环的前置关系', { code: 'relation_cycle' })
  }
  if (file.relations.some((r) => r.project === target.card.id.toUpperCase())) {
    return fail('invalid', '已经是这个项目的前置', { code: 'already_related' })
  }
  const repo = publicRepo(target.status?.remote)
  const relation: WorkbenchRelation = {
    type: 'depends',
    project: target.card.id.toUpperCase(),
    name: target.card.name,
    ...(repo ? { repo } : {})
  }
  const written = await rewriteManifests(project, (pack) => ({
    add: targetsFor(pack, target.packs).map((p) => ({ uuid: p.uuid, version: version(p.version) })),
    remove: []
  }))
  if (!isOk(written)) return written
  await writeMarker(project.dir, { ...file, relations: [...file.relations, relation] })
  return ok(null)
}

/** 对方不在本机时只删除 .mcwb 中的记录（不知道对方包的 UUID）。 */
export async function removePrerequisite(
  project: LoadedProject,
  targetId: string,
  target: LoadedProject | null
): Promise<Result<null>> {
  const file = project.workbench
  if (!file) return fail('invalid', '项目目录或标记不可用，请先处理', { code: 'project_broken' })
  if (target) {
    const uuids = target.packs.map((p) => p.uuid).filter(Boolean)
    const written = await rewriteManifests(project, () => ({ add: [], remove: uuids }))
    if (!isOk(written)) return written
  }
  const relations = file.relations.filter((r) => r.project !== targetId.toUpperCase())
  if (relations.length !== file.relations.length) {
    await writeMarker(project.dir, { ...file, relations })
  }
  return ok(null)
}
