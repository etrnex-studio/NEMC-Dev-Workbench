/** 游戏日志行的分级：主进程据此统计错误数，日志窗口据此着色与过滤；按文本启发式判断。 */
export type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'success' | 'plain'

const RULES: readonly (readonly [LogLevel, RegExp])[] = [
  ['error', /\[(ERROR|FATAL|CRITICAL)\]|Traceback \(most recent call last\)|^\s*\w*Error: /],
  ['warn', /\[(WARN|WARNING)\]/],
  ['debug', /\[DEBUG\]/],
  ['success', /\bSUC(CESS)?\b|success!/i],
  ['info', /\[INFO\]/]
]

/** 去掉行首的来源前缀（调试模组给 Python 输出加的 [Python]、MCDK 的 [MCDK]）后再判断。 */
const bodyOf = (text: string): string => text.replace(/^\[(?:Python|MCDK)\] ?/, '')

export function levelOf(text: string): LogLevel {
  const body = bodyOf(text)
  for (const [level, pattern] of RULES) if (pattern.test(body)) return level
  return 'plain'
}

/** Traceback 的后续行（缩进的 File 行、源码行、最后的异常行）也算错误的一部分。 */
export const isTracebackDetail = (text: string): boolean => /^\s+File "|^\s{4}\S/.test(bodyOf(text))

/** 逐行定级：Traceback 的后续行随前一行算作错误；previous 为上一批最后一行的级别。 */
export function levelsOf(texts: readonly string[], previous: LogLevel | null = null): LogLevel[] {
  let last = previous
  return texts.map((text) => {
    const own = levelOf(text)
    last = own === 'plain' && last === 'error' && isTracebackDetail(text) ? 'error' : own
    return last
  })
}
