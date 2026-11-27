/** 审查结果的分组、筛选、文案键与纯文本报告；不依赖界面，便于测试。 */
import {
  REVIEW_STAGES,
  type ReviewFinding,
  type ReviewResult,
  type ReviewSeverity,
  type ReviewStage
} from '../../../../../../../shared/dto/review'

export type ReviewFilter = 'all' | ReviewSeverity

export interface SeverityCounts {
  readonly error: number
  readonly warning: number
}

export interface StageGroup {
  readonly stage: ReviewStage
  /** 当前筛选下的条目，错误在前。 */
  readonly findings: readonly ReviewFinding[]
  /** 整个阶段的计数，不受筛选影响。 */
  readonly counts: SeverityCounts
}

/** 取文案的函数（vue-i18n 的 t 与 te）。 */
export interface Translator {
  readonly t: (key: string, params?: Record<string, unknown>) => string
  readonly te: (key: string) => boolean
}

/** 由 useI18n() 得到 Translator：t 有多个重载，不能直接赋值。 */
export function translator(i18n: {
  t: (key: string, named: Record<string, unknown>) => string
  te: (key: string) => boolean
}): Translator {
  return { t: (key, params) => i18n.t(key, params ?? {}), te: (key) => i18n.te(key) }
}

type Params = ReviewFinding['params']

/** 文案随参数变化的规则：按参数选子键（review.rules.<规则>.<子键>）。 */
const VARIANTS: ReadonlyMap<string, (params: Params) => string> = new Map([
  ['type-folder-missing', (p: Params) => String(p['kind'])],
  ['min-engine-version', (p: Params) => (p['version'] ? 'low' : 'missing')],
  ['manifest-encoding', (p: Params) => String(p['problem'])],
  ['pack-list-mismatch', (p: Params) => String(p['problem'])],
  ['json-parse', (p: Params) => (p['message'] ? 'syntax' : 'encoding')],
  ['json-nonstandard', (p: Params) => String(p['problem'])],
  ['script-unchecked', (p: Params) => (p['reason'] === 'path_encoding' ? 'path' : 'other')],
  ['sapi', (p: Params) => String(p['what'])],
  ['repeated-chars', (p: Params) => String(p['kind'])]
])

export function countFindings(findings: readonly ReviewFinding[]): SeverityCounts {
  const error = findings.filter((f) => f.severity === 'error').length
  return { error, warning: findings.length - error }
}

const RANK: Readonly<Record<ReviewSeverity, number>> = { error: 0, warning: 1 }

/** 按固定的阶段顺序分组，没有条目的阶段也列出；组内错误在前，其余保持原顺序。 */
export function groupByStage(
  findings: readonly ReviewFinding[],
  filter: ReviewFilter
): StageGroup[] {
  const byStage = new Map<ReviewStage, ReviewFinding[]>(REVIEW_STAGES.map((s) => [s, []]))
  for (const f of findings) byStage.get(f.stage)?.push(f)
  return REVIEW_STAGES.map((stage) => {
    const all = byStage.get(stage) ?? []
    const shown = all
      .filter((f) => filter === 'all' || f.severity === filter)
      .sort((a, b) => RANK[a.severity] - RANK[b.severity])
    return { stage, findings: shown, counts: countFindings(all) }
  })
}

/** 位置：项目内路径（没有时为包内路径）加行号；针对整个包的为 null。 */
export function locationText(f: ReviewFinding): string | null {
  const file = f.projectFile ?? f.file
  if (!file) return null
  return f.line === null ? file : `${file}:${f.line}`
}

function ruleKey(f: Pick<ReviewFinding, 'rule' | 'params'>): string {
  const variant = VARIANTS.get(f.rule)
  const base = `review.rules.${f.rule}`
  return variant ? `${base}.${variant(f.params)}` : base
}

/** 规则的说明；没有文案的规则（较新的规则 ID）显示规则 ID 与参数。 */
export function findingMessage(f: ReviewFinding, tr: Translator): string {
  const key = ruleKey(f)
  if (tr.te(key)) return tr.t(key, { ...f.params })
  const params = Object.entries(f.params)
    .map(([name, value]) => `${name}=${value}`)
    .join(', ')
  return params ? `${f.rule} (${params})` : f.rule
}

/** 差异表条目的说明与建议写法；不认识的条目只给一句通用说明。 */
export function gapText(gap: string, tr: Translator): { explain: string; suggest: string | null } {
  const key = `review.gaps.${gap}`
  if (!tr.te(`${key}.explain`)) return { explain: tr.t('review.result.gapUnknown'), suggest: null }
  return { explain: tr.t(`${key}.explain`), suggest: tr.t(`${key}.suggest`) }
}

export interface ReportLabels {
  /** 报告开头的几行（项目、时间、计数与脚本检查）。 */
  readonly head: readonly string[]
  readonly empty: string
  readonly stage: (stage: ReviewStage) => string
  readonly severity: (severity: ReviewSeverity) => string
  readonly code: (code: number) => string
  readonly message: (f: ReviewFinding) => string
}

function reportLine(f: ReviewFinding, labels: ReportLabels): string {
  return [
    labels.severity(f.severity),
    f.code === null ? null : labels.code(f.code),
    locationText(f),
    labels.message(f)
  ]
    .filter((part): part is string => part !== null)
    .join('  ')
}

/** 纯文本报告：开头为摘要，之后按阶段分段，每条一行（等级、错误码、文件与行、说明）。 */
export function reportText(result: ReviewResult, labels: ReportLabels): string {
  const lines = [...labels.head]
  const groups = groupByStage(result.findings, 'all').filter((g) => g.findings.length)
  if (!groups.length) lines.push('', labels.empty)
  for (const g of groups) {
    lines.push('', `[${labels.stage(g.stage)}]`)
    for (const f of g.findings) lines.push(reportLine(f, labels))
  }
  return lines.join('\n')
}
