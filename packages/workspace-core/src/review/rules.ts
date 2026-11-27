/**
 * 模拟审查的规则表：每条规则的阶段、官方错误码、默认等级与出处（ADR-0025：没有出处的规则不进入）。
 * 规则 ID 即界面文案键 review.rules.<id>；说明见 docs/architecture/review.md。
 */

import { REVIEW_DOCS, type ReviewSeverity, type ReviewStage } from '@workbench/shared'

export type { ReviewSeverity, ReviewStage }

/** 出处：官方页面（读取日期）、机审的实际返回（提交日期），或所有者对平台环境的说明。 */
type RuleSource =
  | { readonly kind: 'doc'; readonly url: string; readonly read: string }
  | { readonly kind: 'review' | 'owner'; readonly date: string; readonly note: string }

interface RuleSpec {
  readonly stage: ReviewStage
  readonly code: number | null
  readonly severity: ReviewSeverity
  readonly sources: readonly RuleSource[]
}

const READ = '2026-11-27'
const ERRORS: RuleSource = { kind: 'doc', url: REVIEW_DOCS.errors, read: READ }
const UPLOAD: RuleSource = { kind: 'doc', url: REVIEW_DOCS.upload, read: READ }
const WHITELIST: RuleSource = { kind: 'doc', url: REVIEW_DOCS.whitelist, read: READ }
const IMPORT_TEST: RuleSource = {
  kind: 'review',
  date: '2026-11-27',
  note: '所有者的白名单导入测试：逐行导入白名单的 456 项，code_check 返回 E0401、E0611；白名单外的 os 没有被报'
}
const API_CHECK: RuleSource = {
  kind: 'review',
  date: '2026-10-30',
  note: '机审报告的 api_check 返回 __import__；code_check 返回 E0401、E0611、E1136'
}
const INFERENCE: RuleSource = {
  kind: 'review',
  date: '2026-11-16',
  note: '机审报告的 code_check 返回 E0633、E0602'
}

const JSON_CHECK: RuleSource = {
  kind: 'review',
  date: '2026-11-27',
  note: '机审对编辑器生成的二进制 .json 返回 file <名称> UnicodeDecode check error 与 file <名称> invalid json data'
}

const rule = (stage: ReviewStage, code: number | null, severity: ReviewSeverity): RuleSpec => ({
  stage,
  code,
  severity,
  sources: [ERRORS]
})

/** 出处不只是错误码页面的规则。 */
const cited = (spec: RuleSpec, sources: readonly RuleSource[]): RuleSpec => ({ ...spec, sources })

export const REVIEW_RULES = {
  'name-non-ascii': rule('archive', 16, 'warning'),
  'mcp-file': rule('archive', 36, 'warning'),
  'type-folder-missing': cited(rule('packs', 24, 'warning'), [ERRORS, UPLOAD]),
  'unrecognized-folder': rule('packs', 24, 'warning'),
  'resource-has-entities': rule('packs', 10, 'warning'),
  'root-extra-files': rule('packs', 24, 'warning'),
  'resource-pack-folder': rule('packs', 20, 'warning'),
  'world-root': cited(rule('structure', 10, 'warning'), [ERRORS, UPLOAD]),
  'world-file-missing': rule('structure', 6, 'warning'),
  'level-dat-unreadable': rule('structure', 30, 'warning'),
  'addon-has-level': rule('structure', 13, 'warning'),
  'structures-depth': rule('structure', 6, 'warning'),
  'manifest-missing': rule('manifest', 10, 'warning'),
  'min-engine-version': rule('manifest', 37, 'warning'),
  'manifest-encoding': rule('manifest', 38, 'warning'),
  'pack-list-mismatch': cited(rule('manifest', null, 'warning'), [UPLOAD]),
  'json-encoding': cited(rule('json', 40, 'error'), [ERRORS, JSON_CHECK]),
  'json-parse': cited(rule('json', 40, 'error'), [ERRORS, JSON_CHECK]),
  'json-nonstandard': cited(rule('json', 40, 'warning'), [ERRORS, JSON_CHECK]),
  'json-numeric-key': rule('json', 40, 'warning'),
  'player-render-controllers': rule('content', 29, 'warning'),
  'audio-not-ogg': rule('content', 33, 'warning'),
  'ogg-bitrate': rule('content', 33, 'warning'),
  'glyph-size': rule('content', 34, 'warning'),
  sapi: rule('content', 43, 'warning'),
  'editor-leftover': rule('python', 18, 'warning'),
  // 本地没能检查的脚本（读不了、路径含系统代码页以外的字符、检查时出错），不是平台规则
  'script-unchecked': rule('python', null, 'warning'),
  'repeated-chars': rule('python', 35, 'warning'),
  syntax: rule('python', 8, 'error'),
  'forbidden-call': cited(rule('python', 18, 'error'), [
    ERRORS,
    API_CHECK,
    { kind: 'owner', date: '2026-11-27', note: '平台环境禁止 exec 与 eval' }
  ]),
  'not-whitelisted': cited(rule('python', 18, 'warning'), [WHITELIST, IMPORT_TEST]),
  pylint: cited(rule('python', 18, 'error'), [ERRORS, API_CHECK, INFERENCE, IMPORT_TEST])
} as const satisfies Readonly<Record<string, RuleSpec>>

export type ReviewRuleId = keyof typeof REVIEW_RULES

/** 机审实测报过的 pylint 消息：报为错误，其余 pylint 消息为警告。 */
export const PYLINT_REPORTED: ReadonlySet<string> = new Set([
  'E0401',
  'E0611',
  'E1136',
  'E0633',
  'E0602'
])

/** 本地 pylint 1.9 会报、机审确认不报的消息，运行时关闭。 */
export const PYLINT_DISABLED: readonly string[] = ['E1101', 'E1102', 'E1111']

/** 禁止的名字与等级：__import__ 机审实测会报，exec、eval 为平台环境禁止。 */
export const FORBIDDEN_NAMES: Readonly<Record<string, ReviewSeverity>> = {
  __import__: 'error',
  exec: 'warning',
  eval: 'warning'
}

/** 名称中允许的最多连续相同字符数（错误码 35：超过 5 个）。 */
export const MAX_REPEATED_CHARS = 5
