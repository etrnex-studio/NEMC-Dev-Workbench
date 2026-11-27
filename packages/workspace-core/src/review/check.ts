/** 依次运行 archive–content 各阶段与 python 阶段中不需要 Python 的部分；全部阶段都跑完再汇总。 */
import type { ProjectType } from '@workbench/shared'
import type { ReviewFinding } from './finding'
import { joinPath } from './layout'
import { importRoots, type ScriptScope } from './python/whitelist'
import { REVIEW_STAGES } from '@workbench/shared'
import type { ReviewStage } from './rules'
import { stageContext, type StageContext } from './stages/context'
import { contentStage } from './stages/content'
import { filesStage, scriptsOf } from './stages/files'
import { jsonStage } from './stages/json'
import { manifestStage } from './stages/manifest'
import { archiveStage, packsStage } from './stages/packs'
import { structureStage } from './stages/structure'
import type { PackageTree } from './tree'

export interface PackageReview {
  /** 按平台的方式（类型文件夹）识别出的包与世界。 */
  readonly recognized: {
    readonly behavior: number
    readonly resource: number
    readonly world: boolean
  }
  readonly findings: readonly ReviewFinding[]
  /** 交给 Python 检查的脚本（包内路径）。 */
  readonly scripts: readonly string[]
  readonly scope: ScriptScope
}

type Stage = (ctx: StageContext) => ReviewFinding[] | Promise<ReviewFinding[]>

const STAGES: readonly (readonly [ReviewStage, Stage])[] = [
  ['archive', archiveStage],
  ['packs', packsStage],
  ['structure', structureStage],
  ['manifest', manifestStage],
  ['json', jsonStage],
  ['content', contentStage],
  ['python', filesStage]
]

function recognizedOf(ctx: StageContext): PackageReview['recognized'] {
  const kinds = ctx.packs.map((p) => p.platform)
  const world = ctx.layout.world
  return {
    behavior: kinds.filter((k) => k === 'behavior').length,
    resource: kinds.filter((k) => k === 'resource').length,
    world: world !== null && ctx.index.entry(joinPath(world, 'level.dat'))?.dir === false
  }
}

/** 进入每个阶段前回调（用于进度）。 */
export async function reviewPackage(
  tree: PackageTree,
  type: ProjectType,
  onStage: (stage: ReviewStage) => void = () => undefined
): Promise<PackageReview> {
  const ctx = await stageContext(tree, type)
  const findings: ReviewFinding[] = []
  for (const [stage, run] of STAGES) {
    onStage(stage)
    findings.push(...(await run(ctx)))
  }
  const scripts = scriptsOf(ctx)
  const files = new Set(ctx.index.tree.entries.filter((e) => !e.dir).map((e) => e.path))
  const scope = { files, roots: importRoots(files, ctx.layout.packs) }
  return { recognized: recognizedOf(ctx), findings, scripts, scope }
}

const rank = (stage: ReviewStage): number => REVIEW_STAGES.indexOf(stage)

/** 按阶段排序（同一阶段内保持原顺序）。 */
export const sortFindings = (findings: readonly ReviewFinding[]): ReviewFinding[] =>
  [...findings].sort((a, b) => rank(a.stage) - rank(b.stage))

/** 第一个有错误的阶段。 */
export function firstFailing(findings: readonly ReviewFinding[]): ReviewStage | null {
  return (
    REVIEW_STAGES.find((s) => findings.some((f) => f.stage === s && f.severity === 'error')) ?? null
  )
}
