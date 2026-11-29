/** 运行中实例的离箱 MCDK 工具调用与游戏窗口截图封装。 */
import { readFile, realpath, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, isAbsolute, relative } from 'node:path'
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import type { McdkToolCallResult, McdkToolImage } from '../../../../shared/dto/logs'
import type { TestingCtx } from '../testing.ctx'
import type { McdkCliPort, McdkTargetPort } from '../testing.ports'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const IMAGE_MIMES: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
}
const PATH_KEYS = ['path', 'file_path', 'output_path', 'image_path', 'file'] as const

type Json = Record<string, unknown>

const asObject = (v: unknown): Json | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : null

function parseJson(text: string): Json | null {
  try {
    return asObject(JSON.parse(text))
  } catch {
    return null
  }
}

async function liveTarget(
  ctx: TestingCtx,
  sourceId: string
): Promise<Result<{ cli: McdkCliPort; target: McdkTargetPort }>> {
  const source = ctx.registry.get(sourceId)
  const target = source?.live ? source.target : null
  if (!source || !target) return fail('invalid', '这个实例已经结束', { code: 'not_live' })
  return mapOk(await ctx.deps.mcdk.cli(), (cli) => ({ cli, target }))
}

function findImagePath(value: unknown): string | null {
  const obj = asObject(value)
  if (!obj) return null
  for (const key of PATH_KEYS) {
    if (typeof obj[key] === 'string' && obj[key].trim()) return obj[key].trim()
  }
  return obj['data'] ? findImagePath(obj['data']) : null
}

async function isWithinRoots(filePath: string, roots: readonly string[]): Promise<boolean> {
  const realFile = await realpath(filePath).catch(() => null)
  if (!realFile) return false
  for (const root of roots) {
    const realRoot = await realpath(root).catch(() => null)
    if (!realRoot) continue
    const rel = relative(realRoot, realFile)
    if (rel && !rel.startsWith('..') && !isAbsolute(rel)) return true
  }
  return false
}

async function readImageFile(
  filePath: string,
  allowedRoots: readonly string[]
): Promise<McdkToolImage | null> {
  const mimeType = IMAGE_MIMES[extname(filePath).toLowerCase()]
  if (!mimeType || !(await isWithinRoots(filePath, allowedRoots))) return null
  try {
    const info = await stat(filePath)
    if (!info.isFile() || info.size === 0 || info.size > MAX_IMAGE_BYTES) return null
    const data = (await readFile(filePath)).toString('base64')
    return { data, mimeType }
  } catch {
    return null
  }
}

/** 离箱调用运行中实例的任意 MCDK 工具（如 mc_input、wait、自定义插件工具）。 */
export async function callMcdkTool(
  ctx: TestingCtx,
  input: { sourceId: string; tool: string; args: Record<string, unknown> }
): Promise<Result<McdkToolCallResult>> {
  const live = await liveTarget(ctx, input.sourceId)
  if (!isOk(live)) return live
  const started = Date.now()
  const called = await live.value.cli.call(live.value.target, input.tool, input.args)
  return mapOk(called, (c) => ({
    ok: c.ok,
    output: c.output,
    text: c.text,
    structured: c.structured,
    images: c.images ?? [],
    durationMs: Date.now() - started
  }))
}

/** 截取游戏窗口画面：封装 capture_game_window，优先取 MCDK 返回的图片块，否则只读取工作区或临时目录下的截图文件。 */
export async function captureScreenshot(
  ctx: TestingCtx,
  input: { sourceId: string; args: Record<string, unknown> }
): Promise<Result<McdkToolCallResult>> {
  const live = await liveTarget(ctx, input.sourceId)
  if (!isOk(live)) return live
  // 禁止外部通过参数覆写截图输出路径到工作区以外的位置
  const safeArgs = Object.fromEntries(
    Object.entries(input.args).filter(([key]) => !(PATH_KEYS as readonly string[]).includes(key))
  )
  const called = await callMcdkTool(ctx, {
    sourceId: input.sourceId,
    tool: 'capture_game_window',
    args: safeArgs
  })
  if (!isOk(called) || !called.value.ok || called.value.images.length > 0) return called
  const path = findImagePath(called.value.structured) ?? findImagePath(parseJson(called.value.text))
  const allowedRoots = [live.value.target.project, tmpdir()]
  const image = path ? await readImageFile(path, allowedRoots) : null
  return ok(image ? { ...called.value, images: [image] } : called.value)
}
