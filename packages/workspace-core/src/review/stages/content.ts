/** content 阶段：玩家实体的渲染控制器（错误码 29）、音效格式与码率（33）、位图字体尺寸（34）、SAPI 内容（43）。 */
import { asObject, readObjects, readString } from '../../manifest/json-read'
import { parseJsonc } from '../../manifest/jsonc'
import { finding, type ReviewFinding } from '../finding'
import { baseName } from '../layout'
import { decodeUtf8, extOf, MAX_TEXT, type PackInfo, type StageContext } from './context'
import { OGG_HEAD, oggNominalBitrate, PNG_HEAD, pngSize } from './media'

const MIN_RENDER_CONTROLLERS = 4
const MAX_KBPS = 128
const GLYPH_SIDE = 256
const AUDIO = new Set(['wav', 'mp3', 'flac', 'aac', 'm4a', 'wma', 'aif', 'aiff', 'opus', 'fsb'])
const GLYPH = /(^|\/)font\/glyph_[^/]*\.png$/i

const isResource = (pack: PackInfo): boolean =>
  pack.platform === 'resource' || pack.declared === 'resource'
const isBehavior = (pack: PackInfo): boolean =>
  pack.platform === 'behavior' || pack.declared === 'behavior'

async function jsonOf(ctx: StageContext, path: string): Promise<unknown> {
  const bytes = await ctx.index.tree.read(path, MAX_TEXT)
  const text = bytes ? decodeUtf8(bytes) : null
  return text === null ? null : parseJsonc(text)
}

async function playerEntity(ctx: StageContext, path: string): Promise<ReviewFinding[]> {
  const root = asObject(await jsonOf(ctx, path))
  const description = asObject(asObject(root?.['minecraft:client_entity'])?.['description'])
  if (!description) return []
  const controllers = description['render_controllers']
  const count = Array.isArray(controllers) ? controllers.length : 0
  return count < MIN_RENDER_CONTROLLERS
    ? [finding('player-render-controllers', { file: path, params: { count } })]
    : []
}

async function audioFile(
  ctx: StageContext,
  pack: PackInfo,
  path: string
): Promise<ReviewFinding[]> {
  const ext = extOf(path)
  if (ext === 'ogg') {
    const head = await ctx.index.tree.read(path, OGG_HEAD)
    const nominal = head ? oggNominalBitrate(head) : null
    if (nominal === null || nominal <= MAX_KBPS * 1000) return []
    return [finding('ogg-bitrate', { file: path, params: { kbps: Math.round(nominal / 1000) } })]
  }
  const inSounds = path.startsWith(`${pack.path}/sounds/`)
  return inSounds && AUDIO.has(ext)
    ? [finding('audio-not-ogg', { file: path, params: { ext } })]
    : []
}

async function glyph(ctx: StageContext, path: string): Promise<ReviewFinding[]> {
  const head = await ctx.index.tree.read(path, PNG_HEAD)
  const size = head ? pngSize(head) : null
  if (!size || (size.width === GLYPH_SIDE && size.height === GLYPH_SIDE)) return []
  return [finding('glyph-size', { file: path, params: { ...size } })]
}

async function packFiles(ctx: StageContext, pack: PackInfo): Promise<ReviewFinding[]> {
  const out: ReviewFinding[] = []
  const resource = isResource(pack)
  for (const file of ctx.index.filesUnder(pack.path)) {
    const rel = file.path.slice(pack.path.length + 1)
    out.push(...(await audioFile(ctx, pack, file.path)))
    if (resource && baseName(rel) === 'player.entity.json') {
      out.push(...(await playerEntity(ctx, file.path)))
    }
    if (resource && GLYPH.test(rel)) out.push(...(await glyph(ctx, file.path)))
    if (isBehavior(pack) && extOf(rel) === 'js') {
      out.push(finding('sapi', { file: file.path, params: { what: 'js', name: baseName(rel) } }))
    }
  }
  return out
}

/** manifest 里的脚本模块与 @minecraft/* 依赖。 */
async function sapiManifest(ctx: StageContext, pack: PackInfo): Promise<ReviewFinding[]> {
  if (!pack.manifestPath) return []
  const file = pack.manifestPath
  const root = asObject(await jsonOf(ctx, file))
  const modules = readObjects(root?.['modules']).filter(
    (m) => readString(m['type']) === 'script' && readString(m['language']) === 'javascript'
  )
  const deps = readObjects(root?.['dependencies'])
    .map((d) => readString(d['module_name']))
    .filter((name) => name.startsWith('@minecraft/'))
  return [
    ...modules.map((m) => {
      const name = readString(m['entry']) || readString(m['uuid'])
      return finding('sapi', { file, params: { what: 'module', name } })
    }),
    ...deps.map((name) => finding('sapi', { file, params: { what: 'dependency', name } }))
  ]
}

export async function contentStage(ctx: StageContext): Promise<ReviewFinding[]> {
  const out: ReviewFinding[] = []
  for (const pack of ctx.packs) {
    out.push(...(await sapiManifest(ctx, pack)), ...(await packFiles(ctx, pack)))
  }
  return out
}
