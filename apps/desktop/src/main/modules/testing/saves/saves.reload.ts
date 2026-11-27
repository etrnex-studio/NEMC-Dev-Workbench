/** 动态重载：脚本、资源（重载存档后重新进入），以及资源包里的着色器、材质与粒子（按文件逐个重载）。 */
import { readdir } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { fail, isOk, ok, type Result, mapOk } from '@workbench/shared'
import type { TestReloadKind, TestReloadOutcome } from '../../../../shared/dto/testing'
import type { LogSource } from '../logs'
import type { TestingCtx } from '../testing.ctx'
import type { McdkCliPort } from '../testing.ports'
import type { TestSave } from '../testing.schema'

type AssetKind = 'shaders' | 'materials' | 'particles'

/** 每类资源：资源包里的目录、文件筛选、交给游戏的名称（MCDK 热更新使用的同一套规则）与游戏接口。 */
const ASSETS: Readonly<
  Record<AssetKind, { match: RegExp; prefix: string; call: string; module: string }>
> = {
  shaders: {
    match: /./,
    prefix: '',
    call: 'clientlevel.reload_one_shader(name, True)',
    module: 'clientlevel'
  },
  materials: {
    match: /\.material$/i,
    prefix: 'materials/',
    call: 'clientlevel.reload_one_material_file(name, True)',
    module: 'clientlevel'
  },
  particles: {
    match: /\.json$/i,
    prefix: 'particles/',
    call: '_particle_system.load(name)',
    module: '_particle_system'
  }
}

/** 列出目录下的文件（相对路径，用 / 分隔）；目录不存在时为空。 */
async function filesUnder(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])
  return entries
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join('/'))
}

/** 存档装载的各项目的资源包里，这一类资源的名称。 */
async function assetNames(ctx: TestingCtx, projectIds: readonly string[], kind: AssetKind) {
  const { match, prefix } = ASSETS[kind]
  const names: string[] = []
  for (const id of projectIds) {
    const project = await ctx.deps.projects.packsOf(id)
    if (!isOk(project)) continue
    for (const pack of project.value.packs.filter((p) => p.kind === 'resource')) {
      const files = await filesUnder(join(project.value.dir, pack.path, kind))
      names.push(...files.filter((f) => match.test(f)).map((f) => prefix + f))
    }
  }
  return [...new Set(names)]
}

/** 在客户端逐个重载的 Python 代码；名称以 JSON 文本传入，返回成功数与失败项。 */
function assetCode(kind: AssetKind, names: readonly string[]): string {
  const { call, module } = ASSETS[kind]
  return [
    'import json',
    `_names = json.loads(u${JSON.stringify(JSON.stringify(names))})`,
    "_out = {'reloaded': 0, 'failed': []}",
    'try:',
    `    import ${module}`,
    '    for name in _names:',
    '        try:',
    `            if ${call}:`,
    "                _out['reloaded'] += 1",
    '            else:',
    "                _out['failed'].append(name)",
    '        except Exception as error:',
    "            _out['failed'].append(name + ': ' + repr(error))",
    'except Exception as error:',
    "    _out['error'] = repr(error)",
    '_result = _out'
  ].join('\n')
}

async function reloadAssets(
  ctx: TestingCtx,
  input: { save: TestSave; source: LogSource; kind: AssetKind }
): Promise<Result<TestReloadOutcome>> {
  const { save, source, kind } = input
  const names = await assetNames(ctx, [save.projectId, ...save.extraProjectIds], kind)
  if (names.length === 0) return ok({ ok: true, detail: `资源包里没有可重载的${LABEL[kind]}` })
  const cli = await ctx.deps.mcdk.cli()
  if (!isOk(cli) || !source.target) return isOk(cli) ? NOT_RUNNING() : cli
  const called = await cli.value.call(source.target, 'execute_code', {
    code: assetCode(kind, names),
    is_client: true
  })
  return mapOk(called, (v) => ({ ok: v.ok, detail: v.output }))
}

const LABEL: Readonly<Record<AssetKind, string>> = {
  shaders: '着色器',
  materials: '材质',
  particles: '粒子'
}

const NOT_RUNNING = () => fail('invalid', '这个测试存档没有在运行', { code: 'not_running' })

/** 脚本与资源由 MCDK 的工具重载；重载资源后玩家会离开并重新进入存档，记下当时的进入次数以便提示。 */
async function reloadGame(
  cli: McdkCliPort,
  source: LogSource,
  kind: 'scripts' | 'resources'
): Promise<Result<TestReloadOutcome>> {
  if (!source.target) return NOT_RUNNING()
  const tool = kind === 'scripts' ? 'reload_scripts' : 'reload_game'
  const before = source.readyCount
  const called = await cli.call(
    source.target,
    tool,
    kind === 'resources' ? { reload_addons: true } : {}
  )
  if (!isOk(called)) return called
  if (kind === 'resources' && called.value.ok) source.reentering = before
  return ok({ ok: called.value.ok, detail: called.value.output })
}

export async function reloadSave(
  ctx: TestingCtx,
  save: TestSave,
  kind: TestReloadKind
): Promise<Result<TestReloadOutcome>> {
  const source = ctx.registry.liveOf(save.id)
  if (!source) return NOT_RUNNING()
  if (kind !== 'scripts' && kind !== 'resources') return reloadAssets(ctx, { save, source, kind })
  const cli = await ctx.deps.mcdk.cli()
  if (!isOk(cli)) return cli
  const done = await reloadGame(cli.value, source, kind)
  if (isOk(done) && source.reentering !== null) ctx.registry.touch(source)
  return done
}
