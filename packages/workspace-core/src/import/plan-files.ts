import { join } from 'node:path'
import { sortByName } from '../dir-entries'
import type { FileSystemPort } from '../ports'

export interface PlanFilesOptions {
  readonly root: string
  /** 任意层级上按名称跳过的文件或目录（不区分大小写）；.git 默认跳过。 */
  readonly skip: readonly string[]
  /** 为 true 时连同根目录的 .git 一起复制（保留历史与远程），子目录中的 .git 仍跳过。 */
  readonly includeGit?: boolean
}

export interface FilePlan {
  /** 相对 root、使用正斜杠的文件路径。 */
  files: string[]
  /** 需要创建的目录（含空目录）。 */
  dirs: string[]
  /** 找到的文件总数，可能多于 files。 */
  totalFiles: number
  /** 文件数超过上限，files 只含前一部分。 */
  truncated: boolean
}

interface PlanState {
  readonly fs: FileSystemPort
  readonly root: string
  readonly skip: ReadonlySet<string>
  readonly plan: FilePlan
}

/** 一次复制的文件数上限；超出时 truncated 为 true，调用方应拒绝复制而不是复制一部分。 */
export const PLAN_FILE_LIMIT = 20_000
/** 超出上限后只再计数到这里，误选大目录时不必遍历到底。 */
const MAX_COUNTED = PLAN_FILE_LIMIT * 5

function addFile(plan: FilePlan, path: string): void {
  plan.totalFiles += 1
  if (plan.files.length < PLAN_FILE_LIMIT) plan.files.push(path)
  else plan.truncated = true
}

async function visit(state: PlanState, rel: string): Promise<void> {
  const entries = await state.fs.list(rel ? join(state.root, rel) : state.root)
  if (!entries) return
  for (const entry of sortByName(entries)) {
    if (state.plan.totalFiles >= MAX_COUNTED) return
    if (state.skip.has(entry.name.toLowerCase())) continue
    const path = rel ? `${rel}/${entry.name}` : entry.name
    if (entry.kind === 'file') addFile(state.plan, path)
    else {
      state.plan.dirs.push(path)
      await visit(state, path)
    }
  }
}

/** 根目录的 .git 整体加入复制计划（不受跳过规则影响）。 */
async function addGitDir(ctx: { fs: FileSystemPort; root: string; plan: FilePlan }): Promise<void> {
  if (!(await ctx.fs.list(join(ctx.root, '.git')))) return
  const inner = await planFiles({ root: join(ctx.root, '.git'), skip: [] }, ctx.fs)
  ctx.plan.dirs.push('.git', ...inner.dirs.map((d) => `.git/${d}`))
  ctx.plan.files.push(...inner.files.map((f) => `.git/${f}`))
  ctx.plan.totalFiles += inner.totalFiles
  ctx.plan.truncated ||= inner.truncated || ctx.plan.files.length > PLAN_FILE_LIMIT
}

/** 列出 root 下要复制的文件与目录，不读取文件内容。 */
export async function planFiles(options: PlanFilesOptions, fs: FileSystemPort): Promise<FilePlan> {
  const skip = new Set(['.git', ...options.skip].map((name) => name.toLowerCase()))
  const plan: FilePlan = { files: [], dirs: [], totalFiles: 0, truncated: false }
  await visit({ fs, root: options.root, skip, plan }, '')
  if (options.includeGit) await addGitDir({ fs, root: options.root, plan })
  return plan
}
