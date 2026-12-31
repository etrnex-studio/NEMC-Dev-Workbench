/** 模拟审查：按推断的机审流程检查推送时会上传的包（docs/architecture/review.md）；不修改项目文件。 */
import { z } from 'zod'
import { mapOk } from '@workbench/shared'
import { PROJECT_ID } from '@workbench/workspace-core'
import type {
  ReviewFinding,
  ReviewResult,
  ReviewSeverity,
  ReviewState
} from '../../../../../shared/dto/review'
import { defineTool } from '../define'

const projectId = z
  .string()
  .regex(PROJECT_ID)
  .describe('项目 ID（26 位 ULID，由 projects_list 返回）')

const filters = {
  severity: z.enum(['error', 'warning']).optional().describe('只看这一级；省略时两级都返回'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(500)
    .optional()
    .describe('最多返回的结果条数，错误在前（默认 200）')
}

interface Filters {
  readonly severity?: ReviewSeverity | undefined
  readonly limit?: number | undefined
}

/** 一条结果：文件优先给项目内路径；没有的字段省略。 */
function findingOf(f: ReviewFinding) {
  const file = f.projectFile ?? f.file
  return {
    severity: f.severity,
    stage: f.stage,
    rule: f.rule,
    ...(f.code === null ? {} : { code: f.code }),
    ...(file === null ? {} : { file }),
    ...(f.line === null ? {} : { line: f.line }),
    ...(f.column === null ? {} : { column: f.column }),
    ...(Object.keys(f.params).length ? { params: f.params } : {}),
    ...(f.gap === null ? {} : { gap: f.gap })
  }
}

function resultOf(r: ReviewResult, args: Filters) {
  const limit = args.limit ?? 200
  const shown = r.findings
    .filter((f) => !args.severity || f.severity === args.severity)
    .sort((a, b) => Number(a.severity === 'warning') - Number(b.severity === 'warning'))
  const error = r.findings.filter((f) => f.severity === 'error').length
  return {
    finishedAt: new Date(r.finishedAt).toISOString(),
    recognized: r.recognized,
    files: r.files,
    python: r.python,
    counts: { error, warning: r.findings.length - error },
    firstFailing: r.firstFailing,
    findings: shown.slice(0, limit).map(findingOf),
    ...(shown.length > limit ? { omitted: shown.length - limit } : {})
  }
}

const stateOf = (s: ReviewState, args: Filters) => ({
  running: s.running,
  last: s.last ? resultOf(s.last, args) : null
})

const ABOUT =
  '等级：error 为机审实测会报（导入不符合机审存根、机审报过的 pylint 推断类消息、语法错误、__import__、JSON 解码失败或无效）；warning 为文档或平台不让用、机审是否拦截未实测（不在 Python 模块白名单里的导入、exec 与 eval、错误汇总文档里的结构规则）。' +
  'rule 与 params 是规则与参数（例如 not-whitelisted {module}、pylint {messageId, symbol, message}），code 是官方《打包错误信息汇整》的错误码。' +
  'gap 非空时是机审环境与游戏运行时已知不一致的一处：component 用 GetEngineCompFactory() 创建组件，ui-controls 从界面节点取得控件，view-binder 用 clientApi.GetViewBinderCls()，md5 用 hashlib，missing-module 为机审环境缺少的模块。' +
  '结果是本地检查，不代表能通过机审。'

export const projectReview = defineTool({
  name: 'project_review',
  group: 'projects',
  risk: 'local',
  title: '模拟审查',
  description:
    '按推送的打包方式打出项目的包，按推断的机审流程逐阶段检查：压缩包与文件名、包类型识别、目录结构、manifest、JSON、资源内容、Python 脚本；脚本用用户的 Python 2.7、pylint 1.9.3（astroid 1.6.5）与 mc-netease-sdk 存根（套用机审差异表）检查，Python 环境不可用时这部分跳过（python.state 与 reason）。' +
    '需要几秒到几分钟；同一时间只运行一个；完成后结果保存为上次结果，可以用 project_review_result 再读。' +
    ABOUT,
  input: { projectId, ...filters },
  run: async ({ projectId: id, ...args }, { call }) =>
    mapOk(await call('review:start', { projectId: id }), (r) => resultOf(r, args))
})

export const projectReviewResult = defineTool({
  name: 'project_review_result',
  group: 'projects',
  risk: 'read',
  title: '模拟审查结果',
  description:
    '项目上一次模拟审查的结果（last，没有运行过时为 null），以及正在运行的审查的进度（running）。' +
    ABOUT,
  input: { projectId, ...filters },
  run: async ({ projectId: id, ...args }, { call }) =>
    mapOk(await call('review:state', { projectId: id }), (s) => stateOf(s, args))
})
