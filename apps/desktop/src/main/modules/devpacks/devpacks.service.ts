import { dirname, join } from 'node:path'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  DevPacksOverview,
  DevPackVerifyProgress,
  DevPackVerifyResult,
  DevPackVersion
} from '../../../shared/dto/devpacks'
import type { Logger } from '../../infra/logger'
import type { McStudioLocator } from '../../infra/mcstudio-locator'
import type { DetachedLauncher } from '../../infra/process-runner'
import { chooseDefault, type SavedDefault } from './devpacks.default'
import { launchCommand, parseLaunchArgs, type LaunchCommand } from './devpacks.launch'
import { isFile } from '../../infra/fs-probe'
import { dirSize } from './devpacks.size'
import { downloadingVersions } from './devpacks.updates'
import { isInside, listSources, normalizePath, scanVersions, type ScanCache } from './devpacks.scan'
import { createVerifier, type Verifier } from './devpacks.verify'

// 用户添加的目录数上限
const MAX_DIRS = 20
// 官方最新版本无法获取（见 docs/architecture/devpacks.md §6），“最新”标签因此不出现
const OFFICIAL_LATEST: string | null = null
const STUDIO_EXE = 'MCStudio.exe'

/** 官方工作站的程序（安装目录下的 MCStudio.exe）；没有时为 null。 */
async function studioExe(found: Awaited<ReturnType<McStudioLocator>>): Promise<string | null> {
  if (!found?.installPath) return null
  const exe = join(found.installPath, STUDIO_EXE)
  return (await isFile(exe)) ? exe : null
}

interface DevPackSettings {
  readonly devpackDirs: string[]
  readonly devpackDefault: SavedDefault | null
  readonly devpackLaunchArgs: string
}

export interface DevPacksDeps {
  readonly platform: NodeJS.Platform
  /** 官方工作站下载目录。 */
  readonly locate: McStudioLocator
  readonly settings: {
    get(): Promise<DevPackSettings>
    update(patch: {
      devpackDirs?: string[]
      devpackDefault?: SavedDefault | null
      devpackLaunchArgs?: string
    }): Promise<unknown>
  }
  /** 启动独立运行的程序（不经 shell）。 */
  readonly launch: DetachedLauncher
  /** 经系统对话框选择目录；取消时为 code 为 cancelled 的失败。 */
  readonly chooseDir: () => Promise<Result<string>>
  readonly openPath: (path: string) => Promise<void>
  readonly publish: (progress: DevPackVerifyProgress) => void
  readonly logger: Logger
}

export interface DevPacksService {
  overview(): Promise<DevPacksOverview>
  addDir(): Promise<Result<DevPacksOverview>>
  removeDir(path: string): Promise<Result<DevPacksOverview>>
  /** null 恢复自动选择。 */
  setDefault(target: SavedDefault | null): Promise<Result<DevPacksOverview>>
  verify(path: string): Promise<Result<DevPackVerifyResult>>
  cancelVerify(): void
  openFolder(path: string): Promise<Result<null>>
  launch(path: string): Promise<Result<null>>
  setLaunchArgs(args: string): Promise<Result<DevPacksOverview>>
  /**
   * 供开发测试使用：取指定版本（null 为默认版本）的启动命令，leading 放在额外参数之前。
   * 路径必须是扫描到的版本。
   */
  command(path: string | null, leading: readonly string[]): Promise<Result<LaunchCommand>>
  /** 当前的默认版本；沿用最近一次扫描的结果，还没有扫描过时先扫描。 */
  current(): Promise<{ version: string; path: string } | null>
  sizes(): Promise<Record<string, number>>
  openStudio(): Promise<Result<null>>
}

interface Ctx {
  readonly deps: DevPacksDeps
  readonly norm: (path: string) => string
  readonly same: (a: string, b: string) => boolean
  readonly verifier: Verifier
  /** 路径参数只接受最近一次扫描到的版本目录。 */
  scanned: readonly DevPackVersion[]
  /** 最近一次扫描时找到的官方工作站程序。 */
  studio: string | null
  readonly scanCache: ScanCache
}

/** 开发包是 Windows 程序，其他系统只返回这个结果。 */
const UNSUPPORTED: DevPacksOverview = {
  supported: false,
  sources: [],
  versions: [],
  defaultVersion: null,
  hint: null,
  launchArgs: '',
  officialLatest: null,
  downloading: [],
  studioAvailable: false
}

const unknownPath = () => fail('invalid', '路径不在最近一次扫描结果中', { code: 'unknown_path' })

const known = (ctx: Ctx, path: string): DevPackVersion | null =>
  ctx.scanned.find((v) => ctx.same(v.path, path)) ?? null

async function overview(ctx: Ctx): Promise<DevPacksOverview> {
  const { deps, same } = ctx
  const started = Date.now()
  const settings = await deps.settings.get()
  // 查找失败与未安装官方工作站同样处理
  const found = await deps.locate().catch(() => null)
  const sources = await listSources(found, settings.devpackDirs)
  const [versions, downloading, studio] = await Promise.all([
    scanVersions(sources, { platform: deps.platform, cache: ctx.scanCache }),
    found ? downloadingVersions(found.downloadPath) : [],
    studioExe(found)
  ])
  ctx.studio = studio
  const { defaultVersion, hint } = chooseDefault({
    versions,
    saved: settings.devpackDefault,
    same
  })
  ctx.scanned = versions.map((v) => ({
    ...v,
    isDefault: defaultVersion !== null && same(v.path, defaultVersion.path),
    isLatest: OFFICIAL_LATEST !== null && v.version === OFFICIAL_LATEST
  }))
  deps.logger.info(
    'devpacks',
    `扫描完成：${sources.length} 个来源，${versions.length} 个版本，${Date.now() - started}ms`
  )
  return {
    supported: true,
    sources,
    versions: ctx.scanned,
    defaultVersion,
    hint,
    launchArgs: settings.devpackLaunchArgs,
    officialLatest: OFFICIAL_LATEST,
    downloading,
    studioAvailable: studio !== null
  }
}

async function addDir(ctx: Ctx): Promise<Result<DevPacksOverview>> {
  const chosen = await ctx.deps.chooseDir()
  if (!isOk(chosen)) return chosen
  const { devpackDirs } = await ctx.deps.settings.get()
  if (!devpackDirs.some((d) => ctx.same(d, chosen.value))) {
    if (devpackDirs.length >= MAX_DIRS) {
      return fail('invalid', `目录最多 ${MAX_DIRS} 个`, {
        code: 'too_many_dirs',
        params: { limit: MAX_DIRS }
      })
    }
    await ctx.deps.settings.update({ devpackDirs: [...devpackDirs, chosen.value] })
  }
  return ok(await overview(ctx))
}

/** 移除目录；设为默认的版本随目录一起不再出现时，恢复自动选择。 */
async function removeDir(ctx: Ctx, path: string): Promise<Result<DevPacksOverview>> {
  const { deps, norm, same } = ctx
  const { devpackDirs, devpackDefault } = await deps.settings.get()
  const target = devpackDirs.find((d) => same(d, path))
  if (target === undefined) return unknownPath()
  await deps.settings.update({ devpackDirs: devpackDirs.filter((d) => d !== target) })
  const next = await overview(ctx)
  const lost =
    devpackDefault !== null &&
    isInside(norm(devpackDefault.path), norm(target)) &&
    !next.versions.some((v) => same(v.path, devpackDefault.path))
  if (!lost) return ok(next)
  await deps.settings.update({ devpackDefault: null })
  return ok(await overview(ctx))
}

async function setDefault(
  ctx: Ctx,
  target: SavedDefault | null
): Promise<Result<DevPacksOverview>> {
  const version = target && known(ctx, target.path)
  if (target && !version) return unknownPath()
  await ctx.deps.settings.update({
    devpackDefault: version ? { version: version.version, path: version.path } : null
  })
  return ok(await overview(ctx))
}

/** 第一个 await 之前已登记校验任务，随后到达的取消请求一定能找到它。 */
async function verify(ctx: Ctx, path: string): Promise<Result<DevPackVerifyResult>> {
  const version = known(ctx, path)
  if (!version) return unknownPath()
  const result = await ctx.verifier.run(version.path)
  if (isOk(result)) {
    const { total, mismatched, missing, cancelled } = result.value
    ctx.deps.logger.info(
      'devpacks',
      `完整性校验 ${version.version}：${total} 个文件，不一致 ${mismatched.length}，缺失 ${missing.length}${cancelled ? '，已取消' : ''}`
    )
  }
  return result
}

async function openFolder(ctx: Ctx, path: string): Promise<Result<null>> {
  const version = known(ctx, path)
  if (!version) return unknownPath()
  await ctx.deps.openPath(version.path)
  return ok(null)
}

async function command(
  ctx: Ctx,
  input: { path: string | null; leading: readonly string[] }
): Promise<Result<LaunchCommand>> {
  // 用最近一次扫描的结果（打开开发测试页时已扫描）；启动时不再重新扫描
  if (!ctx.scanned.length) await overview(ctx)
  const settings = await ctx.deps.settings.get()
  const target = input.path ?? ctx.scanned.find((v) => v.isDefault)?.path ?? null
  if (target === null) return fail('invalid', '没有可用的开发包', { code: 'no_devpack' })
  const version = known(ctx, target)
  if (!version) return unknownPath()
  return launchCommand(version, { extraArgs: settings.devpackLaunchArgs, leading: input.leading })
}

async function launch(ctx: Ctx, path: string): Promise<Result<null>> {
  const cmd = await command(ctx, { path, leading: [] })
  if (!isOk(cmd)) return cmd
  const started = await ctx.deps.launch(cmd.value.exe, cmd.value.args, { cwd: cmd.value.cwd })
  if (started.pid === null) {
    return fail('internal', '无法启动开发包', { code: 'devpack_launch_failed' })
  }
  ctx.deps.logger.info('devpacks', `已启动开发包 ${cmd.value.version}`)
  return ok(null)
}

async function setLaunchArgs(ctx: Ctx, args: string): Promise<Result<DevPacksOverview>> {
  const parsed = parseLaunchArgs(args)
  if (!isOk(parsed)) return parsed
  await ctx.deps.settings.update({ devpackLaunchArgs: args.trim() })
  return ok(await overview(ctx))
}

function unsupportedService(): DevPacksService {
  return {
    overview: async () => UNSUPPORTED,
    addDir: async () => ok(UNSUPPORTED),
    removeDir: async () => ok(UNSUPPORTED),
    setDefault: async () => ok(UNSUPPORTED),
    verify: async () => unknownPath(),
    cancelVerify: () => undefined,
    openFolder: async () => unknownPath(),
    launch: async () => unknownPath(),
    setLaunchArgs: async () => ok(UNSUPPORTED),
    command: async () => fail('invalid', '开发包只支持 Windows', { code: 'windows_only' }),
    current: async () => null,
    sizes: async () => ({}),
    openStudio: async () => fail('invalid', '官方工作站只有 Windows 版', { code: 'windows_only' })
  }
}

export function createDevPacksService(deps: DevPacksDeps): DevPacksService {
  if (deps.platform !== 'win32') return unsupportedService()
  const norm = (path: string): string => normalizePath(path, deps.platform)
  const ctx: Ctx = {
    deps,
    norm,
    same: (a, b) => norm(a) === norm(b),
    verifier: createVerifier(deps.publish),
    scanned: [],
    studio: null,
    scanCache: new Map()
  }
  return {
    overview: () => overview(ctx),
    addDir: () => addDir(ctx),
    removeDir: (path) => removeDir(ctx, path),
    setDefault: (target) => setDefault(ctx, target),
    verify: (path) => verify(ctx, path),
    cancelVerify: () => ctx.verifier.cancel(),
    openFolder: (path) => openFolder(ctx, path),
    launch: (path) => launch(ctx, path),
    setLaunchArgs: (args) => setLaunchArgs(ctx, args),
    command: (path, leading) => command(ctx, { path, leading }),
    async current() {
      if (!ctx.scanned.length) await overview(ctx)
      const found = ctx.scanned.find((v) => v.isDefault)
      return found ? { version: found.version, path: found.path } : null
    },
    async openStudio() {
      if (!ctx.studio) await overview(ctx)
      if (!ctx.studio) return fail('invalid', '没有找到官方工作站', { code: 'studio_missing' })
      const started = await deps.launch(ctx.studio, [], { cwd: dirname(ctx.studio) })
      return started.pid === null
        ? fail('internal', '无法启动官方工作站', { code: 'studio_launch_failed' })
        : ok(null)
    },
    async sizes() {
      const entries = await Promise.all(
        ctx.scanned.map(async (v) => [v.path, await dirSize(v.path)] as const)
      )
      return Object.fromEntries(entries)
    }
  }
}
