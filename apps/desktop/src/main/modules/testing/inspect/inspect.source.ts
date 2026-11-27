/**
 * Traceback 定位：日志里的路径可能是模块的相对路径，也可能是 Lane 里包目录下的绝对路径。
 * 从最长的后缀开始，在存档装载的各项目的包目录与项目根目录下找第一个存在的文件，用 VS Code 打开。
 */
import { isAbsolute, join, relative } from 'node:path'
import { fail, isOk, type Result } from '@workbench/shared'
import { pathExists } from '../../../infra/fs-probe'
import { openSaves, type TestingCtx } from '../testing.ctx'

/** 只在 dir 里面找：路径段里的 . 与 .. 一律去掉，拼出的结果也须仍在 dir 之内。 */
async function locate(dirs: readonly string[], file: string): Promise<string | null> {
  const parts = file.split(/[\\/]+/).filter((p) => p && p !== '.' && p !== '..')
  for (let i = 0; i < parts.length; i += 1) {
    const rest = parts.slice(i).join('/')
    for (const dir of dirs) {
      const candidate = join(dir, rest)
      const inside = relative(dir, candidate)
      if (inside.startsWith('..') || isAbsolute(inside)) continue
      if (await pathExists(candidate)) return candidate
    }
  }
  return null
}

/** 存档装载的项目：项目目录与它的各个包目录。 */
async function roots(ctx: TestingCtx, projectIds: readonly string[]) {
  const found: { dir: string; dirs: string[] }[] = []
  for (const id of projectIds) {
    const project = await ctx.deps.projects.packsOf(id)
    if (!isOk(project)) continue
    const { dir, packs } = project.value
    found.push({ dir, dirs: [...packs.map((p) => join(dir, p.path)), dir] })
  }
  return found
}

export async function openSource(
  ctx: TestingCtx,
  input: { sourceId: string; file: string; line: number }
): Promise<Result<null>> {
  const source = ctx.registry.get(input.sourceId)
  if (!source) return fail('invalid', '日志来源不存在', { code: 'unknown_source' })
  const opened = await openSaves(ctx)
  if (!isOk(opened)) return opened
  const save = (await opened.value.store.read()).saves.find((s) => s.id === source.saveId)
  const projects = await roots(ctx, [source.projectId, ...(save?.extraProjectIds ?? [])])
  for (const project of projects) {
    const path = await locate(project.dirs, input.file)
    if (path) return ctx.deps.openInEditor(project.dir, path, input.line)
  }
  return fail('invalid', `在项目里找不到 ${input.file}`, {
    code: 'source_missing',
    params: { file: input.file }
  })
}
