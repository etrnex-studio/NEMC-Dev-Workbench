/** python 阶段中不需要 Python 的部分：编辑器残留（错误码 18）、脚本路径中的连续相同字符（35）；列出要交给 Python 检查的脚本。 */
import { finding, type ReviewFinding } from '../finding'
import { baseName } from '../layout'
import { MAX_REPEATED_CHARS } from '../rules'
import { extOf, type StageContext } from './context'

/** “导出（含编辑信息）”留下的文件与目录。 */
const EDITOR_FILES = new Set(['studio.json', 'work.mcscfg', '.unSaveMark', 'edit.log'])
const EDITOR_DIRS = new Set(['.mcs'])

const REPEATED = new RegExp(`(.)\\1{${MAX_REPEATED_CHARS},}`, 'u')

/** 名称里是否有超过上限的连续相同字符。 */
const hasRepeatedChars = (name: string): boolean => REPEATED.test(name)

/** 各包里的 .py 文件（包内路径）。 */
export const scriptsOf = (ctx: StageContext): string[] =>
  ctx.packs.flatMap((pack) =>
    ctx.index
      .filesUnder(pack.path)
      .filter((f) => extOf(f.path) === 'py')
      .map((f) => f.path)
  )

function leftovers(ctx: StageContext): ReviewFinding[] {
  return ctx.index.tree.entries
    .filter((e) => (e.dir ? EDITOR_DIRS : EDITOR_FILES).has(baseName(e.path)))
    .map((e) => finding('editor-leftover', { file: e.path, params: { name: baseName(e.path) } }))
}

/** 脚本在包内的各级目录名与文件名（不含扩展名）。 */
function repeatedNames(ctx: StageContext): ReviewFinding[] {
  const seen = new Set<string>()
  const out: ReviewFinding[] = []
  for (const pack of ctx.packs) {
    for (const file of scriptsOf({ ...ctx, packs: [pack] })) {
      const parts = file.slice(pack.path.length + 1).split('/')
      parts.forEach((part, i) => {
        const name = i === parts.length - 1 ? part.replace(/\.py$/i, '') : part
        const path = [pack.path, ...parts.slice(0, i + 1)].join('/')
        if (seen.has(path) || !hasRepeatedChars(name)) return
        seen.add(path)
        out.push(finding('repeated-chars', { file: path, params: { name, kind: 'file' } }))
      })
    }
  }
  return out
}

export const filesStage = (ctx: StageContext): ReviewFinding[] => [
  ...leftovers(ctx),
  ...repeatedNames(ctx)
]
