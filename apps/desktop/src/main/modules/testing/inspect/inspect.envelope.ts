/** MCDK 工具结果的解读：取出结构化结果（没有时按文字里的 JSON 解析），工具报告的错误转成失败，字段映射成语义类型。 */
import { fail, ok, type Result } from '@workbench/shared'
import type {
  JsonUiChildren,
  JsonUiNode,
  JsonUiScreens,
  PerfAvailability,
  PerfJob
} from '../../../../shared/dto/logs'

type Json = Record<string, unknown>

export interface ToolCall {
  readonly ok: boolean
  /** 文字输出，失败时还带着原因。 */
  readonly output: string
  /** 只有工具的文字输出；工具把结果写成 JSON 文本时从这里解析。 */
  readonly text: string
  readonly structured: unknown
}

export interface ToolBody {
  readonly data: Json
  readonly job: Json
}

const asObject = (v: unknown): Json | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : null

function parseJson(text: string): Json | null {
  try {
    return asObject(JSON.parse(text))
  } catch {
    return null
  }
}

/** 工具报告的错误：说明用工具自己的原文，没有时用文字输出。 */
function toolError(body: Json, output: string): Result<never> {
  const error = asObject(body['error']) ?? {}
  const message = String(error['message'] ?? '') || output || 'MCDK 工具失败'
  return fail('rejected', message, { code: String(error['code'] ?? 'tool_error') })
}

/** 工具成功时取出 data 与 job；失败时为 rejected。 */
export function toolBody(called: ToolCall): Result<ToolBody> {
  const body = asObject(called.structured) ?? parseJson(called.text) ?? {}
  if (!called.ok || body['ok'] === false) return toolError(body, called.output)
  return ok({ data: asObject(body['data']) ?? {}, job: asObject(body['job']) ?? {} })
}

export function jobOf(job: Json): Result<PerfJob> {
  if (typeof job['id'] !== 'string') {
    return fail('unknown', 'MCDK 没有返回性能分析任务', { code: 'perf_no_job' })
  }
  return ok({
    id: job['id'],
    state: String(job['state'] ?? ''),
    message: String(job['status_message'] ?? ''),
    partial: job['partial'] === true
  })
}

/** /doctor 的结果里 Native 性能分析那一项；没有列出时视为可以。 */
export function availabilityOf(data: Json): PerfAvailability {
  const list = Array.isArray(data['capabilities']) ? data['capabilities'] : []
  const native = list.map(asObject).find((e) => e?.['kind'] === 'native.cpu')
  const available = native?.['available'] !== false
  return { available, reason: available ? null : String(native?.['reason'] ?? '') }
}

/** /screens：界面列表（全名）与最上层的界面。 */
export function screensOf(data: Json): JsonUiScreens {
  const screens = Array.isArray(data['screens']) ? data['screens'].map(String) : []
  const top = String(data['top_screen_fullname'] ?? '')
  return { screens, top: screens.includes(top) ? top : null }
}

const lastSegment = (path: string): string => path.replace(/\/+$/, '').split('/').pop() ?? ''

/** 调试器给出的控件（/children --detail 的子项、/overview 的根）。 */
function nodeOf(value: unknown): JsonUiNode {
  const o = asObject(value) ?? {}
  const path = String(o['path'] ?? '')
  const count = o['children_count']
  return {
    path,
    name: typeof o['name'] === 'string' && o['name'] ? o['name'] : lastSegment(path),
    type: typeof o['type'] === 'string' ? o['type'] : null,
    visible: typeof o['visible'] === 'boolean' ? o['visible'] : null,
    childCount: typeof count === 'number' ? count : null
  }
}

/** /children：children_count 为 null 表示这个控件不是可以列出子控件的容器。 */
export function childrenOf(data: Json): JsonUiChildren {
  const list = Array.isArray(data['children']) ? data['children'] : []
  return {
    nodes: list.map(nodeOf),
    truncated: data['truncated'] === true,
    enumerable: data['children_count'] !== null && data['children_count'] !== undefined
  }
}

/**
 * 界面的根控件：/overview 在原版界面的几个候选根中探测到的（screen_overviews[].roots，只取 ok 的），
 * 加上 /mod-ui 列出的、属于这个界面的模组自定义界面（native_component_path）。/ 本身不能列出子控件。
 */
export function rootsOf(overview: Json, modUi: Json | null, screen: string): JsonUiNode[] {
  const overviews = Array.isArray(overview['screen_overviews']) ? overview['screen_overviews'] : []
  const mine = overviews.map(asObject).find((o) => o?.['screen'] === screen) ?? null
  const roots = (Array.isArray(mine?.['roots']) ? mine['roots'] : [])
    .filter((r) => asObject(r)?.['ok'] === true)
    .map(nodeOf)
  const stacks = ['ui_screen_stack', 'ui_stack'].flatMap((k) =>
    Array.isArray(modUi?.[k]) ? (modUi[k] as unknown[]) : []
  )
  const pushed = (Array.isArray(modUi?.['pushed_screens']) ? modUi['pushed_screens'] : []).map(
    (p) => asObject(p)?.['node']
  )
  const ofScreen = (name: unknown) =>
    typeof name === 'string' && (name === screen || screen.endsWith(`.${name}`))
  // 模组界面节点的 children_count 是 Python 侧的子节点数，不代表原生控件，所以子控件数记为未知
  const modRoots = [...stacks, ...pushed]
    .map(asObject)
    .filter((n) => ofScreen(n?.['screen_name']) && typeof n?.['native_component_path'] === 'string')
    .map((n) => nodeOf({ path: n?.['native_component_path'], name: n?.['name'] }))
  const seen = new Set<string>()
  return [...modRoots, ...roots].filter((n) => n.path && !seen.has(n.path) && seen.add(n.path))
}
