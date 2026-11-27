/**
 * 禁用词体检：入库文件中不得出现本地词表里的名称，规则见 docs/conventions/engineering.md §1「注释」。
 * 词表放在不入库的 .local/forbidden-words.txt（每行一个，# 开头为注释）；没有词表时跳过。
 */
import { existsSync, readFileSync } from 'node:fs'
import { trackedFiles } from './tracked-files.ts'

const WORDLIST = '.local/forbidden-words.txt'
const TEXT = /\.(ts|vue|js|cjs|mjs|css|html|json|md|ya?ml|txt)$|(^|\/)[^./]+$/

if (!existsSync(WORDLIST)) {
  console.log(`未找到本地禁用词表 ${WORDLIST}，跳过`)
} else {
  const words = readFileSync(WORDLIST, 'utf8')
    .split(/\r?\n/)
    .map((w) => w.trim())
    .filter((w) => w && !w.startsWith('#'))
  const hits: string[] = []
  for (const file of trackedFiles().filter((f) => TEXT.test(f) && existsSync(f))) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        const lower = line.toLowerCase()
        words.forEach(
          (w, n) =>
            lower.includes(w.toLowerCase()) && hits.push(`${file}:${i + 1}  词表第 ${n + 1} 项`)
        )
      })
  }
  hits.forEach((h) => console.log(h))
  console.log(
    hits.length ? `\n禁用词体检：${hits.length} 处命中` : `禁用词体检通过（${words.length} 个词）`
  )
  process.exitCode = hits.length ? 1 : 0
}
