/** 启动脚本的输出 → 结果：语法、禁用的名字、连续相同字符、白名单之外的导入、按机审实测分级的 pylint 消息与差异标记。 */
import { finding, type ReviewFinding } from '../finding'
import { FORBIDDEN_NAMES, PYLINT_REPORTED } from '../rules'
import { gapOf } from './gaps'
import type { LauncherFile, LauncherOutput, LintMessage } from './launcher'
import { isCustomModule, whitelisted, type ScriptScope } from './whitelist'

export interface PythonFindingsInput {
  /** 与启动脚本配置的 files 同序的包内路径。 */
  readonly scripts: readonly string[]
  readonly scope: ScriptScope
  readonly output: LauncherOutput
}

function nameFindings(file: string, data: LauncherFile): ReviewFinding[] {
  return data.names.map(({ name, line, column, reason }) =>
    reason === 'forbidden'
      ? finding('forbidden-call', {
          file,
          line,
          column,
          params: { name },
          severity: FORBIDDEN_NAMES[name] ?? 'warning'
        })
      : finding('repeated-chars', { file, line, column, params: { name, kind: 'identifier' } })
  )
}

function importFindings(scope: ScriptScope, file: string, data: LauncherFile): ReviewFinding[] {
  const seen = new Set<string>()
  const out: ReviewFinding[] = []
  for (const ref of data.imports) {
    const key = `${ref.line}:${ref.module}`
    if (!ref.module || seen.has(key)) continue
    seen.add(key)
    if (isCustomModule(scope, file, ref) || whitelisted(ref.module, ref.names)) continue
    const { line, column, module } = ref
    out.push(finding('not-whitelisted', { file, line, column, params: { module } }))
  }
  return out
}

function fileFindings(
  input: PythonFindingsInput,
  file: string,
  data: LauncherFile
): ReviewFinding[] {
  if (data.error) return [finding('script-unchecked', { file, params: { reason: data.error } })]
  if (data.syntax) {
    const { line, column, message } = data.syntax
    return [finding('syntax', { file, line, column, params: { message } })]
  }
  return [...nameFindings(file, data), ...importFindings(input.scope, file, data)]
}

/** E0401 与 E0611 消息里的模块（E0611 为 模块.名字）。 */
function messageModule(message: LintMessage): string | null {
  if (message.messageId === 'E0401')
    return /Unable to import '([^']+)'/.exec(message.message)?.[1] ?? null
  if (message.messageId !== 'E0611') return null
  const match = /No name '([^']+)' in module '([^']+)'/.exec(message.message)
  return match ? `${match[2]}.${match[1]}` : null
}

function lintFinding(file: string, message: LintMessage): ReviewFinding {
  const { line, column, messageId, symbol } = message
  const module = messageModule(message)
  return finding('pylint', {
    file,
    line,
    column,
    severity: PYLINT_REPORTED.has(messageId) ? 'error' : 'warning',
    params: { messageId, symbol, message: message.message },
    gap: module ? gapOf(module) : null
  })
}

export function pythonFindings(input: PythonFindingsInput): ReviewFinding[] {
  const { scripts, output } = input
  const own = output.files.flatMap((data, i) => {
    const file = scripts[i]
    return file === undefined ? [] : fileFindings(input, file, data)
  })
  const lint = output.lint.messages.flatMap((m) => {
    const file = scripts[m.file]
    return file === undefined ? [] : [lintFinding(file, m)]
  })
  return [...own, ...lint]
}
