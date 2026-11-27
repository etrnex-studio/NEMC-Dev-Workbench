/** structure 阶段：世界的顶层文件夹与必需文件（错误码 6、10、30），附加包不含世界（13），structures/ 的层数（6）。 */
import { isWorldType } from '@workbench/shared'
import { parseLevelDat } from '../../world/level-dat'
import { finding, type ReviewFinding } from '../finding'
import { baseName, joinPath } from '../layout'
import type { StageContext } from './context'

const LEVEL_DAT_MAX = 16 * 1024 * 1024

/** 世界里必需的条目与缺失时对应的错误码。 */
const WORLD_FILES: readonly { name: string; dir: boolean; code: number }[] = [
  { name: 'level.dat', dir: false, code: 30 },
  { name: 'level.dat_old', dir: false, code: 6 },
  { name: 'levelname.txt', dir: false, code: 6 },
  { name: 'db', dir: true, code: 6 }
]

/** structures/ 下相对路径的段数上限。 */
const MAX_STRUCTURE_DEPTH = 2

/** zip 只应有一个顶层文件夹。 */
function worldRoot(ctx: StageContext): ReviewFinding[] {
  const top = ctx.index.children('')
  return top.length === 1 && top[0]?.dir
    ? []
    : [finding('world-root', { params: { count: top.length } })]
}

async function worldFindings(ctx: StageContext): Promise<ReviewFinding[]> {
  const out = worldRoot(ctx)
  const world = ctx.layout.world
  for (const item of WORLD_FILES) {
    const entry = world === null ? undefined : ctx.index.entry(joinPath(world, item.name))
    if (entry && entry.dir === item.dir) continue
    out.push(finding('world-file-missing', { code: item.code, params: { name: item.name } }))
  }
  const levelPath = world === null ? null : joinPath(world, 'level.dat')
  const level = levelPath ? await ctx.index.tree.read(levelPath, LEVEL_DAT_MAX) : null
  if (levelPath && level && !parseLevelDat(level)) {
    out.push(finding('level-dat-unreadable', { file: levelPath }))
  }
  return out
}

function packsWithLevel(ctx: StageContext): ReviewFinding[] {
  return ctx.index.tree.entries
    .filter((e) => !e.dir && baseName(e.path) === 'level.dat')
    .map((e) => finding('addon-has-level', { file: e.path }))
}

function structureDepth(ctx: StageContext): ReviewFinding[] {
  const out: ReviewFinding[] = []
  for (const pack of ctx.packs) {
    const root = `${pack.path}/structures`
    for (const file of ctx.index.filesUnder(root)) {
      const depth = file.path.slice(root.length + 1).split('/').length
      if (depth > MAX_STRUCTURE_DEPTH) {
        out.push(finding('structures-depth', { file: file.path, params: { depth } }))
      }
    }
  }
  return out
}

export async function structureStage(ctx: StageContext): Promise<ReviewFinding[]> {
  const own = isWorldType(ctx.type) ? await worldFindings(ctx) : packsWithLevel(ctx)
  return [...own, ...structureDepth(ctx)]
}
