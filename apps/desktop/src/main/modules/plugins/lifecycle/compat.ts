/** 插件运行环境与语义化版本范围兼容性检查（pluginApi、workbench、系统平台硬校验，MCDK 与开发包软告警）。 */
import { PLUGIN_CONTRACT_VERSION, type PluginManifest } from '@workbench/plugin-contract'

interface SemverParts {
  readonly major: number
  readonly minor: number
  readonly patch: number
}

function parseSemver(raw: string): SemverParts | null {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(raw.trim())
  if (!m) return null
  return {
    major: Number(m[1] ?? 0),
    minor: Number(m[2] ?? 0),
    patch: Number(m[3] ?? 0)
  }
}

function cmpSemver(a: SemverParts, b: SemverParts): number {
  if (a.major !== b.major) return Math.sign(a.major - b.major)
  if (a.minor !== b.minor) return Math.sign(a.minor - b.minor)
  return Math.sign(a.patch - b.patch)
}

function matchCaret(cur: SemverParts, base: SemverParts): boolean {
  if (cmpSemver(cur, base) < 0) return false
  if (base.major > 0) return cur.major === base.major
  if (base.minor > 0) return cur.major === 0 && cur.minor === base.minor
  return cur.major === 0 && cur.minor === 0 && cur.patch === base.patch
}

function matchTilde(cur: SemverParts, base: SemverParts): boolean {
  return cmpSemver(cur, base) >= 0 && cur.major === base.major && cur.minor === base.minor
}

function compareByOperator(diff: number, op: string): boolean {
  if (op === '>=') return diff >= 0
  if (op === '<=') return diff <= 0
  if (op === '>') return diff > 0
  if (op === '<') return diff < 0
  return diff === 0
}

function matchClause(cur: SemverParts, clause: string): boolean {
  const c = clause.trim()
  if (!c || c === '*') return true
  if (c.startsWith('^') || c.startsWith('~')) {
    const base = parseSemver(c.slice(1))
    if (!base) return false
    return c.startsWith('^') ? matchCaret(cur, base) : matchTilde(cur, base)
  }
  const opMatch = /^(>=|<=|>|<|=)?\s*(.+)$/.exec(c)
  const base = opMatch ? parseSemver(opMatch[2] ?? '') : null
  if (!opMatch || !base) return false
  return compareByOperator(cmpSemver(cur, base), opMatch[1] ?? '=')
}

export function satisfiesVersionRange(current: string, range: string): boolean {
  const cur = parseSemver(current)
  if (!cur) return false
  const trimmed = range.trim()
  if (!trimmed) return true
  const orBranches = trimmed
    .split('||')
    .map((s) => s.trim())
    .filter(Boolean)
  if (orBranches.length === 0) return false
  return orBranches.some((branch) =>
    branch
      .replace(/([<>]=?|=|\^|~)\s+/g, '$1')
      .split(/\s+/)
      .every((part) => matchClause(cur, part))
  )
}

export interface CompatCheckResult {
  readonly compatible: boolean
  readonly reason: string | null
  readonly warnings: readonly string[]
}

export interface CompatEnv {
  readonly platform: NodeJS.Platform
  readonly workbenchVersion?: string | null
  readonly mcdkVersion?: string | null
  readonly devpackVersion?: string | null
}

function checkSidecarPlatforms(manifest: PluginManifest, platform: NodeJS.Platform): string | null {
  for (const s of manifest.contributes?.sidecar ?? []) {
    if (s.platforms && !s.platforms.includes(platform as 'win32')) {
      return `Sidecar 工具 ${s.id} 仅支持 ${s.platforms.join(', ')}`
    }
  }
  return null
}

function checkHardCompat(manifest: PluginManifest, env: CompatEnv): string | null {
  if (!satisfiesVersionRange(PLUGIN_CONTRACT_VERSION, manifest.engines.pluginApi)) {
    return `插件要求 pluginApi ${manifest.engines.pluginApi}，当前契约版本为 ${PLUGIN_CONTRACT_VERSION}，请更新工作台`
  }
  const reqWb = manifest.engines.workbench?.trim()
  if (reqWb && env.workbenchVersion && !satisfiesVersionRange(env.workbenchVersion, reqWb)) {
    return `插件要求工作台 ${reqWb}，当前版本为 ${env.workbenchVersion}，请更新工作台`
  }
  return checkSidecarPlatforms(manifest, env.platform)
}

function collectEngineWarning(input: {
  readonly label: string
  readonly missingHint: string
  readonly required: string | undefined
  readonly actual: string | null | undefined
}): string | null {
  const req = input.required?.trim()
  if (!req) return null
  if (!input.actual) {
    return `插件建议${input.missingHint} ${req}，当前尚未检测到已配置版本`
  }
  if (!satisfiesVersionRange(input.actual, req)) {
    return `插件要求 ${input.label} ${req}，当前版本为 ${input.actual} (启动测试时可能受限)`
  }
  return null
}

function collectSoftWarnings(manifest: PluginManifest, env: CompatEnv): readonly string[] {
  const out: string[] = []
  const mcdkWarn = collectEngineWarning({
    label: 'MCDK',
    missingHint: '安装 MCDK',
    required: manifest.engines.mcdk,
    actual: env.mcdkVersion
  })
  if (mcdkWarn) out.push(mcdkWarn)
  const devpackWarn = collectEngineWarning({
    label: '开发包',
    missingHint: '选用开发包',
    required: manifest.engines.devpack,
    actual: env.devpackVersion
  })
  if (devpackWarn) out.push(devpackWarn)
  return out
}

export function checkManifestCompatibility(
  manifest: PluginManifest,
  env: CompatEnv
): CompatCheckResult {
  const warnings = collectSoftWarnings(manifest, env)
  const hardReason = checkHardCompat(manifest, env)
  if (hardReason) return { compatible: false, reason: hardReason, warnings }
  return { compatible: true, reason: null, warnings }
}
