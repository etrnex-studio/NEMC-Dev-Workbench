/**
 * 注释体检：注释的量级与内容、代码字符串中的任务指代，规则见 docs/conventions/engineering.md §1「注释」。
 * 用法：node tools/lint/check-comments.ts [--stats]
 */
import { readFileSync } from 'node:fs'
import { collectText, type CommentText, type SourceText } from './collect-text.ts'
import { trackedFiles } from './tracked-files.ts'

type Rule = readonly [RegExp, string]

const SCOPE = /^(apps|packages|tools)\/|^[^/]+\.(js|cjs|mjs)$/
const EXT = /\.(ts|vue|js|cjs|mjs|css)$/
const EXCLUDE = /\.gen\.ts$|\/node_modules\/|^tools\/lint\//

const TASK_REFS: readonly Rule[] = [
  // 后面紧跟数字的是 SVG 路径坐标（M5 12h14），不算编号
  [/(?<![A-Za-z0-9_.#-])[MP]\d+(?:\.\d+)?\+?(?![A-Za-z0-9_]|\s*-?\d)/, '里程碑或阶段编号'],
  [/本轮|这轮|上轮|下一轮|第[一二三四五六七八九十百\d]+[轮版]/, '会话轮次'],
  [/第[一二三四五六七八九十\d]+阶段|本阶段/, '阶段指代'],
  [/待实机|待验证项/, '待办状态']
]
const COMMENT_ONLY: readonly Rule[] = [
  [/20\d{2}-\d{2}-\d{2}/, '日期'],
  [/(作者|用户)[^，。]{0,8}(定|指出|要求)/, '谁定的'],
  [/⚠/, '⚠ 符号'],
  [/\*\*[^*]+\*\*/, '**加粗**'],
  [/^>\s/, '> 引用块'],
  [/^#{1,6}\s/, 'markdown 小标题']
]
const SEPARATOR: Rule = [/^[=\-─═*#]{8,}$/, '分隔线']

interface Finding {
  file: string
  line: number
  rule: string
}

function sizeFindings(c: CommentText): string[] {
  if (c.header && c.body.length > 2) return [`文件头注释 ${c.body.length} 行，上限 2 行`]
  if (!c.header && c.block && c.body.length > 3) return [`块注释 ${c.body.length} 行，上限 3 行`]
  return []
}

function contentFindings(c: CommentText): string[] {
  const rules = [...TASK_REFS, ...COMMENT_ONLY, SEPARATOR]
  return rules.filter(([re]) => c.body.some((l) => re.test(l))).map(([, name]) => name)
}

function checkFile(file: string, src: SourceText): Finding[] {
  const out: Finding[] = []
  let run = 0
  let last = -2
  for (const c of src.comments) {
    run = !c.block && c.line === last + 1 ? run + 1 : 1
    last = c.line
    const rules = [...sizeFindings(c), ...contentFindings(c)]
    if (run === 3) rules.push('连续行注释超过 2 行')
    out.push(...rules.map((rule) => ({ file, line: c.line, rule })))
  }
  for (const s of src.strings) {
    for (const [re, name] of TASK_REFS)
      if (re.test(s.text)) out.push({ file, line: s.line, rule: `字符串中的${name}` })
  }
  return out
}

function printStats(all: [string, SourceText][]): void {
  const comments = all.map(([, s]) => s.comments)
  const files = (pred: (c: CommentText) => boolean): number =>
    comments.filter((cs) => cs.some(pred)).length
  const blocks = comments.flat().filter((c) => c.block && !c.header)
  console.log(`文件总数：${all.length}`)
  console.log(
    `有文件头注释：${files((c) => c.header)}；超过 2 行：${files((c) => c.header && c.body.length > 2)}`
  )
  console.log(
    `块注释（不含文件头）：${blocks.length}；单行 ${blocks.filter((c) => c.body.length <= 1).length}`
  )
  for (const [re, name] of [...TASK_REFS, ...COMMENT_ONLY]) {
    console.log(`注释含${name}的文件：${files((c) => c.body.some((l) => re.test(l)))}`)
  }
}

const files = trackedFiles().filter((f) => SCOPE.test(f) && EXT.test(f) && !EXCLUDE.test(f))
const all = files.map((f): [string, SourceText] => [f, collectText(f, readFileSync(f, 'utf8'))])

if (process.argv.includes('--stats')) {
  printStats(all)
} else {
  const findings = all.flatMap(([f, src]) => checkFile(f, src))
  for (const x of findings) console.log(`${x.file}:${x.line}  ${x.rule}`)
  console.log(
    findings.length
      ? `\n注释体检：${findings.length} 处不符合规范`
      : `注释体检通过（${files.length} 个文件）`
  )
  process.exitCode = findings.length ? 1 : 0
}
