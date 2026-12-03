import { join } from 'node:path'
import { isOk, PROJECT_KINDS } from '@workbench/shared'
import { PROJECT_DIR, WORKBENCH_PATH } from '../config/project-dir'
import { parseWorkbench } from '../config/workbench'
import { WORKBENCH_LIMITS } from '../config/workbench-limits'
import type { PackKind, ProjectType, WorkbenchFile } from '../config/workbench.types'
import { hasEntry } from '../dir-entries'
import { mapWorkType, parseWorkConfig, type WorkConfig } from '../mcstudio/work-config'
import type { DirEntry, FileSystemPort } from '../ports'
import {
  isStandardWorldEntries,
  pathLabel,
  probePackAt,
  readPackListUuids,
  readRootWorld,
  scanAllPacks,
  type BedrockPack,
  type BedrockWorld,
  type StructureDiagnostic
} from './structure-scan'

export type {
  BedrockPack,
  BedrockWorld,
  PackTypeFolders,
  StructureDiagnostic,
  StructureDiagnosticCode,
  StructureDiagnosticSeverity
} from './structure-scan'
export { hasStandardWorld, resolveContentRoot } from './structure-scan'
export { isIgnoredStructureDir } from './exclude'

export type DetectionKind = 'workbench' | 'packs' | 'mcstudio' | 'none'
export type TypeAuthority = 'workbench' | 'mcstudio' | 'platform' | 'inferred' | 'none'

export interface AuthorityHint {
  readonly source: 'platform' | 'mcstudio'
  readonly type: ProjectType
}

export interface LoadProjectOptions {
  /** 来自平台组件或 MC Studio 的权威项目类型；存在且与结构同类时优先采纳。 */
  readonly authority?: AuthorityHint | null
}

export interface ProjectMarkers {
  readonly workbench: WorkbenchFile | null
  readonly mcstudio: WorkConfig | null
  readonly hasLegacyRootWorkbench: boolean
}

/** 标准基岩版项目文件结构对象：导入、项目加载、打包与模拟审查共用的单一结构模型。 */
export interface BedrockProject {
  readonly root: string
  readonly kind: DetectionKind
  readonly family: 'world' | 'packs' | null
  readonly type: ProjectType | null
  readonly authority: TypeAuthority
  /** 非 null 表示项目根目录是标准世界（同时存在 level.dat 与 db/）。 */
  readonly world: BedrockWorld | null
  readonly packs: readonly BedrockPack[]
  readonly markers: ProjectMarkers
  readonly diagnostics: readonly StructureDiagnostic[]
}

function inferType(packs: readonly BedrockPack[], hasWorld: boolean): ProjectType | null {
  if (hasWorld) return 'map'
  if (packs.some((p) => p.kind === 'behavior')) return 'addon'
  return packs.length ? 'texture' : null
}

function familyOf(hasWorld: boolean, hasPacks: boolean): 'world' | 'packs' | null {
  if (hasWorld) return 'world'
  return hasPacks ? 'packs' : null
}

function applyAuthority(
  inferred: ProjectType | null,
  family: 'world' | 'packs' | null,
  hint: AuthorityHint | null | undefined
): { readonly type: ProjectType | null; readonly authority: TypeAuthority } {
  if (hint && family !== null && PROJECT_KINDS[hint.type].family === family) {
    return { type: hint.type, authority: hint.source }
  }
  if (inferred !== null) return { type: inferred, authority: 'inferred' }
  return { type: null, authority: 'none' }
}

function warnIfOverLimit(packs: readonly BedrockPack[], diagnostics: StructureDiagnostic[]): void {
  if (packs.length <= WORKBENCH_LIMITS.packs) return
  diagnostics.push({
    severity: 'warning',
    code: 'pack_limit_exceeded',
    message: `共识别到 ${packs.length} 个包，超过单项目上限（${WORKBENCH_LIMITS.packs} 个），超出部分未登记`
  })
}

interface LoadContext {
  readonly dir: string
  readonly entries: readonly DirEntry[]
  readonly hasLegacyRootWorkbench: boolean
  readonly fs: FileSystemPort
  readonly diagnostics: StructureDiagnostic[]
}

async function verifyDeclaredPacks(
  ctx: LoadContext,
  file: WorkbenchFile,
  packLists: Readonly<Record<PackKind, ReadonlySet<string> | null>>
): Promise<BedrockPack[]> {
  const packs: BedrockPack[] = []
  for (const declared of file.packs) {
    const probe = await probePackAt({ dir: ctx.dir, path: declared.path, packLists, fs: ctx.fs })
    if (probe.state === 'missing' || probe.state === 'other') {
      ctx.diagnostics.push({
        severity: 'warning',
        code: 'pack_missing',
        message: `${pathLabel(declared.path)} 缺少 manifest.json`,
        path: declared.path
      })
      continue
    }
    if (probe.state === 'invalid' || probe.state === 'skipped') {
      ctx.diagnostics.push({
        severity: probe.state === 'invalid' ? 'warning' : 'info',
        code: probe.state === 'invalid' ? 'manifest_unreadable' : 'pack_skipped',
        message: probe.note,
        path: declared.path
      })
      continue
    }
    if (probe.pack.kind !== declared.kind) {
      ctx.diagnostics.push({
        severity: 'warning',
        code: 'pack_kind_mismatch',
        message: `${pathLabel(declared.path)} 的类型与 .mcwb/workbench.json 不一致，以 manifest 为准`,
        path: declared.path
      })
    }
    packs.push(probe.pack)
  }
  return packs
}

async function readMcStudioConfig(
  dir: string,
  entries: readonly DirEntry[],
  fs: FileSystemPort
): Promise<WorkConfig | null> {
  if (!hasEntry(entries, 'work.mcscfg', 'file')) return null
  const text = await fs.readText(join(dir, 'work.mcscfg'))
  return text === null ? null : parseWorkConfig(text)
}

async function fromWorkbench(
  ctx: LoadContext,
  file: WorkbenchFile,
  mcstudio: WorkConfig | null
): Promise<BedrockProject> {
  const world = await readRootWorld(ctx.dir, ctx.entries, ctx.fs)
  const packLists = await readPackListUuids(ctx.dir, ctx.fs)
  const packs = await verifyDeclaredPacks(ctx, file, packLists)
  const discovered = await scanAllPacks({
    dir: ctx.dir,
    entries: ctx.entries,
    hasWorld: world !== null,
    packLists,
    fs: ctx.fs,
    diagnostics: []
  })
  const declaredSet = new Set(file.packs.map((p) => p.path.toLowerCase()))
  const extra = discovered.filter((p) => !declaredSet.has(p.path.toLowerCase()))
  if (extra.length > 0) {
    ctx.diagnostics.push({
      severity: 'info',
      code: 'pack_unregistered',
      message: `目录中另发现 ${extra.length} 个未在 .mcwb 中登记的包（可在项目信息页重新识别）`
    })
  }
  return {
    root: ctx.dir,
    kind: 'workbench',
    family: PROJECT_KINDS[file.type].family,
    type: file.type,
    authority: 'workbench',
    world,
    packs,
    markers: { workbench: file, mcstudio, hasLegacyRootWorkbench: ctx.hasLegacyRootWorkbench },
    diagnostics: ctx.diagnostics
  }
}

function resolveMcStudioType(
  config: WorkConfig | null,
  diagnostics: StructureDiagnostic[]
): { readonly type: ProjectType | null; readonly authority: TypeAuthority } | null {
  const mapped = config ? mapWorkType(config) : null
  if (!mapped) {
    diagnostics.push({
      severity: 'warning',
      code: 'mcstudio_config_invalid',
      message: 'work.mcscfg 无法解析',
      path: 'work.mcscfg'
    })
    return null
  }
  if ('unsupported' in mapped) {
    diagnostics.push({
      severity: 'warning',
      code: 'mcstudio_unsupported',
      message: mapped.unsupported,
      path: 'work.mcscfg'
    })
    return { type: null, authority: 'none' }
  }
  return { type: mapped.type, authority: 'mcstudio' }
}

async function fromMcStudio(
  ctx: LoadContext,
  world: BedrockWorld | null,
  mcstudio: WorkConfig | null
): Promise<BedrockProject> {
  const packLists = await readPackListUuids(ctx.dir, ctx.fs)
  const mcType = resolveMcStudioType(mcstudio, ctx.diagnostics)
  const packs = await scanAllPacks({ ...ctx, hasWorld: world !== null, packLists })
  warnIfOverLimit(packs, ctx.diagnostics)
  const hasWorld = world !== null
  const inferred = inferType(packs, hasWorld)
  const resolved = mcType ?? {
    type: inferred,
    authority: inferred ? ('inferred' as const) : ('none' as const)
  }
  return {
    root: ctx.dir,
    kind: 'mcstudio',
    family: resolved.type
      ? PROJECT_KINDS[resolved.type].family
      : familyOf(hasWorld, packs.length > 0),
    type: resolved.type,
    authority: resolved.authority,
    world,
    packs,
    markers: { workbench: null, mcstudio, hasLegacyRootWorkbench: ctx.hasLegacyRootWorkbench },
    diagnostics: ctx.diagnostics
  }
}

async function fromPacks(
  ctx: LoadContext,
  world: BedrockWorld | null,
  authority?: AuthorityHint | null
): Promise<BedrockProject> {
  const packLists = await readPackListUuids(ctx.dir, ctx.fs)
  const packs = await scanAllPacks({ ...ctx, hasWorld: world !== null, packLists })
  warnIfOverLimit(packs, ctx.diagnostics)
  const hasWorld = world !== null
  const found = packs.length > 0 || hasWorld
  if (!found) {
    ctx.diagnostics.push({
      severity: 'error',
      code: 'no_project_content',
      message: '没有找到 .mcwb/workbench.json、work.mcscfg 或可识别的 manifest.json'
    })
  }
  const family = familyOf(hasWorld, packs.length > 0)
  const resolved = applyAuthority(inferType(packs, hasWorld), family, authority)
  return {
    root: ctx.dir,
    kind: found ? 'packs' : 'none',
    family,
    type: resolved.type,
    authority: resolved.authority,
    world,
    packs,
    markers: {
      workbench: null,
      mcstudio: null,
      hasLegacyRootWorkbench: ctx.hasLegacyRootWorkbench
    },
    diagnostics: ctx.diagnostics
  }
}

function unreadableProject(dir: string, diagnostics: StructureDiagnostic[]): BedrockProject {
  diagnostics.push({ severity: 'error', code: 'dir_unreadable', message: '目录不存在或无法读取' })
  return {
    root: dir,
    kind: 'none',
    family: null,
    type: null,
    authority: 'none',
    world: null,
    packs: [],
    markers: { workbench: null, mcstudio: null, hasLegacyRootWorkbench: false },
    diagnostics
  }
}

async function readMarkerFile(
  dir: string,
  entries: readonly DirEntry[],
  fs: FileSystemPort
): Promise<{ readonly file: WorkbenchFile | null; readonly invalidMessage: string | null }> {
  if (!hasEntry(entries, PROJECT_DIR, 'dir')) return { file: null, invalidMessage: null }
  const text = await fs.readText(join(dir, WORKBENCH_PATH))
  if (text === null) return { file: null, invalidMessage: null }
  const parsed = parseWorkbench(text)
  return isOk(parsed)
    ? { file: parsed.value, invalidMessage: null }
    : { file: null, invalidMessage: parsed.message }
}

/** 唯一标准项目结构加载器：优先 `.mcwb/workbench.json`，其次 MC Studio 配置，最后按目录内容识别。 */
export async function loadBedrockProject(
  dir: string,
  fs: FileSystemPort,
  options?: LoadProjectOptions
): Promise<BedrockProject> {
  const diagnostics: StructureDiagnostic[] = []
  const entries = await fs.list(dir)
  if (!entries) return unreadableProject(dir, diagnostics)
  const hasLegacyRootWorkbench = hasEntry(entries, 'workbench.json', 'file')
  const ctx: LoadContext = { dir, entries, hasLegacyRootWorkbench, fs, diagnostics }
  const mcstudio = await readMcStudioConfig(dir, entries, fs)
  const marker = await readMarkerFile(dir, entries, fs)
  if (marker.file) return fromWorkbench(ctx, marker.file, mcstudio)
  if (marker.invalidMessage) {
    diagnostics.push({
      severity: 'warning',
      code: 'marker_invalid',
      message: `.mcwb/workbench.json 无法使用：${marker.invalidMessage}`,
      path: WORKBENCH_PATH
    })
  } else if (hasLegacyRootWorkbench) {
    diagnostics.push({
      severity: 'info',
      code: 'legacy_root_workbench',
      message: '根目录的旧版 workbench.json 已不再使用，将按当前目录结构生成 .mcwb/workbench.json',
      path: 'workbench.json'
    })
  }
  const world = await readRootWorld(dir, entries, fs)
  if (hasEntry(entries, 'work.mcscfg', 'file')) return fromMcStudio(ctx, world, mcstudio)
  return fromPacks(ctx, world, options?.authority)
}

/** 不看标记重新扫描目录中的全部包（用于“重新识别包”）。 */
export async function scanProjectPacks(
  dir: string,
  fs: FileSystemPort
): Promise<{
  readonly packs: readonly BedrockPack[]
  readonly hasWorld: boolean
  readonly notes: string[]
}> {
  const entries = await fs.list(dir)
  if (!entries) return { packs: [], hasWorld: false, notes: ['目录不存在或无法读取'] }
  const hasWorld = isStandardWorldEntries(entries)
  const packLists = await readPackListUuids(dir, fs)
  const diagnostics: StructureDiagnostic[] = []
  const packs = await scanAllPacks({ dir, entries, hasWorld, packLists, fs, diagnostics })
  return { packs, hasWorld, notes: diagnosticMessages(diagnostics) }
}

/** 将结构化诊断格式化为面向界面的说明列表。 */
export function diagnosticMessages(
  diagnostics: readonly StructureDiagnostic[],
  includeInfo = true
): string[] {
  return diagnostics.filter((d) => includeInfo || d.severity !== 'info').map((d) => d.message)
}
