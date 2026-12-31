/** 离箱 MCDK 调试与 CLI 工具：在工作台主进程中直接调用本机 MCDK，解决沙箱内 Agent 无法运行 mcdk.exe 的限制。 */
import { z } from 'zod'
import { isOk, ok } from '@workbench/shared'
import type { ToolContent } from '@workbench/mcp-server'
import { defineTool, richResult } from '../define'
import { sourceOfSave } from '../views'

const saveId = z
  .string()
  .regex(/^s[0-9a-f]{10}$/)
  .describe('测试存档 ID（testing_saves 返回的 id）')

const jsonArgs = z
  .record(z.string().min(1).max(64), z.unknown())
  .refine((r) => Object.keys(r).length <= 32, '参数键数不能超过 32 个')
  .default({})
  .describe('传给 MCDK 工具的 JSON 参数对象（最多 32 个键，键名长度 1–64）')

function formatMcdkResult(res: {
  ok: boolean
  output: string
  text: string
  structured: unknown
  images: readonly { readonly data: string; readonly mimeType: string }[]
  durationMs: number
}) {
  const meta = {
    ok: res.ok,
    output: res.output,
    structured: res.structured,
    imageCount: res.images.length,
    durationMs: res.durationMs
  }
  if (res.images.length === 0) return ok(meta)
  const content: ToolContent[] = [
    { type: 'text', text: JSON.stringify(meta, null, 2) },
    ...res.images.map((img) => ({
      type: 'image' as const,
      data: img.data,
      mimeType: img.mimeType
    }))
  ]
  return ok(richResult(content))
}

export const testingMcdkCall = defineTool({
  name: 'testing_mcdk_call',
  group: 'testing',
  risk: 'local',
  title: '调用 MCDK 工具',
  description:
    '经工作台离箱调用运行中测试实例的任意 MCDK 工具（如 wait、get_game_state、mc_input、capture_game_window 或项目 C++ 插件注册的工具）。无需在沙箱中直接运行 mcdk.exe。',
  input: {
    saveId,
    tool: z
      .string()
      .regex(/^[A-Za-z][A-Za-z0-9_.:-]{0,63}$/)
      .describe('MCDK 工具名'),
    args: jsonArgs
  },
  async run(args, ctx) {
    const source = await sourceOfSave(ctx, args.saveId, 'live')
    if (!isOk(source)) return source
    const res = await ctx.call('logs:mcdk-call', {
      sourceId: source.value.id,
      tool: args.tool,
      args: args.args
    })
    return isOk(res) ? formatMcdkResult(res.value) : res
  }
})

export const testingScreenshot = defineTool({
  name: 'testing_screenshot',
  group: 'testing',
  risk: 'local',
  title: '截取游戏画面',
  description:
    '经工作台离箱调用 MCDK 的 capture_game_window 截取运行中测试游戏的当前画面，并直接返回图片内容块与元数据，便于视觉检查 UI 与渲染效果。',
  input: {
    saveId,
    args: jsonArgs.describe('可选，原样传给 capture_game_window 的附加参数')
  },
  async run(args, ctx) {
    const source = await sourceOfSave(ctx, args.saveId, 'live')
    if (!isOk(source)) return source
    const res = await ctx.call('logs:screenshot', {
      sourceId: source.value.id,
      args: args.args
    })
    return isOk(res) ? formatMcdkResult(res.value) : res
  }
})

export const testingMcdkInput = defineTool({
  name: 'testing_mcdk_input',
  group: 'testing',
  risk: 'local',
  title: '模拟游戏输入',
  description:
    '经工作台离箱调用 MCDK 的 mc_input，在运行中的测试游戏窗口模拟键盘、鼠标或界面操作。具体字段按当前 MCDK 版本的 mc_input 参数传入 args。',
  input: {
    saveId,
    args: jsonArgs.describe('传给 mc_input 的参数对象')
  },
  async run(args, ctx) {
    const source = await sourceOfSave(ctx, args.saveId, 'live')
    if (!isOk(source)) return source
    const res = await ctx.call('logs:mcdk-call', {
      sourceId: source.value.id,
      tool: 'mc_input',
      args: args.args
    })
    return isOk(res) ? formatMcdkResult(res.value) : res
  }
})

export const testingWaitLog = defineTool({
  name: 'testing_wait_log',
  group: 'testing',
  risk: 'read',
  title: '等待日志命中',
  description:
    '等待运行中测试实例的完整会话日志出现匹配 pattern 的行（含模组 print 与 [INFO][Developer] 输出，替代沙箱外 mcdk logs --wait-for）。省略 since 时等待调用之后的新行；传上次 testing_logs 返回的 next 可包含此前已输出的行。',
  input: {
    saveId,
    pattern: z.string().min(1).max(400).describe('要等待的关键字或正则表达式'),
    regex: z.boolean().default(false).describe('是否把 pattern 当作正则表达式（忽略大小写）'),
    since: z.number().int().min(0).optional().describe('起始序号；省略时只匹配调用后的新日志'),
    timeoutSec: z.number().int().min(1).max(60).default(30).describe('最长等待秒数（1–60）')
  },
  async run(args, ctx) {
    const source = await sourceOfSave(ctx, args.saveId, 'live')
    if (!isOk(source)) return source
    return ctx.call('logs:wait', {
      sourceId: source.value.id,
      pattern: args.pattern,
      regex: args.regex,
      ...(args.since !== undefined ? { since: args.since } : {}),
      timeoutMs: args.timeoutSec * 1000
    })
  }
})

export const mcdkCli = defineTool({
  name: 'mcdk_cli',
  group: 'testing',
  risk: 'write',
  restricted: true,
  title: '执行 MCDK 命令',
  description:
    '经工作台离箱执行本机 mcdk.exe 命令行（受控透传，不经 shell，拒绝 dc_* 参数）。仅在已有 testing_* 工具未覆盖时使用；对工作台管理的测试存档不要直接用 mcdk run / stop / lane remove。默认每次询问，未开启“强制解禁权限”时不能设为允许。',
  input: {
    args: z.array(z.string().max(4096)).min(1).max(64).describe('传给 mcdk.exe 的命令行参数数组'),
    cwd: z.string().min(1).max(1024).optional().describe('可选的工作目录（本机已存在的目录）'),
    timeoutSec: z.number().int().min(1).max(180).default(60).describe('超时秒数（1–180）')
  },
  run: async (args, { call }) =>
    call('mcdk:cli', {
      args: args.args,
      ...(args.cwd ? { cwd: args.cwd } : {}),
      timeoutMs: args.timeoutSec * 1000
    })
})
