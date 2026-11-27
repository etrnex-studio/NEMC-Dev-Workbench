/** manifest 阶段：行为包的 manifest（错误码 10）、最低引擎版本（37）、编码与块注释（38）、世界的包列表（上传规则）。 */
import { isWorldType, type PackKind } from '@workbench/shared'
import { commentEnd, stringEnd } from '../../manifest/jsonc'
import { finding, type ReviewFinding } from '../finding'
import { joinPath } from '../layout'
import { packListFindings } from './pack-list'
import { decodeUtf8, type PackInfo, type StageContext } from './context'

const MIN_ENGINE = [1, 18, 0] as const

/** a 是否低于 b（按段比较，缺的段视为 0）。 */
function versionBelow(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x < y
  }
  return false
}

/** 字符串之外有没有块注释（行注释跳过）。 */
function hasBlockComment(text: string): boolean {
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '"') {
      i = stringEnd(text, i)
      continue
    }
    if (ch === '/' && text[i + 1] === '*') return true
    const end = ch === '/' ? commentEnd(text, i) : i
    i = end > i ? end : i + 1
  }
  return false
}

function encodingOf(pack: PackInfo): 'encoding' | 'comment' | null {
  if (!pack.manifestBytes) return null
  const text = decodeUtf8(pack.manifestBytes)
  if (text === null) return 'encoding'
  return hasBlockComment(text) ? 'comment' : null
}

function packManifest(pack: PackInfo): ReviewFinding[] {
  const out: ReviewFinding[] = []
  if (pack.platform === 'behavior' && !pack.manifestPath) {
    out.push(finding('manifest-missing', { file: pack.path, params: { pack: pack.name } }))
  }
  const file = pack.manifestPath
  const problem = encodingOf(pack)
  if (file && problem) {
    out.push(finding('manifest-encoding', { file, params: { pack: pack.name, problem } }))
  }
  const version = pack.manifest?.header.minEngineVersion ?? []
  if (file && pack.declared && (!version.length || versionBelow(version, MIN_ENGINE))) {
    const params = { pack: pack.name, version: version.join('.') }
    out.push(finding('min-engine-version', { file, params }))
  }
  return out
}

const KINDS: readonly PackKind[] = ['behavior', 'resource']

export async function manifestStage(ctx: StageContext): Promise<ReviewFinding[]> {
  const out = ctx.packs.flatMap(packManifest)
  const world = ctx.layout.world
  if (!isWorldType(ctx.type) || world === null) return out
  for (const kind of KINDS) {
    const container = joinPath(world, `${kind}_packs`)
    const packs = ctx.packs.filter((p) => p.path.startsWith(`${container}/`))
    out.push(...(await packListFindings(ctx, { world, kind, packs })))
  }
  return out
}
