/** MCDK 设置的读写：保存在单独的文件里，路径只能经系统对话框选择；下次启动测试时生效。 */
import { randomBytes } from 'node:crypto'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { McdkOptions, McdkPathTarget } from '../../../shared/dto/mcdk'
import type { JsonStore } from '../../infra/json-store'
import { acceptInput, configOf, wantsHotReload } from './mcdk.options.mapper'
import { defaultMcdkOptions } from './mcdk.options.schema'

export interface McdkOptionsDeps {
  readonly store: JsonStore<McdkOptions>
  readonly choose: (target: McdkPathTarget) => Promise<Result<string>>
  readonly changed?: (options: McdkOptions) => void
}

export interface McdkOptionsService {
  get(): Promise<McdkOptions>
  update(input: McdkOptions): Promise<McdkOptions>
  /** 经对话框选择皮肤，或添加一个插件。 */
  choose(target: McdkPathTarget): Promise<Result<McdkOptions>>
  reset(): Promise<McdkOptions>
  /** 启动时用：写进存档配置文件的部分，以及是否打开自动热更新。 */
  launch(): Promise<{ config: Record<string, unknown>; hotReload: boolean; background: boolean }>
}

const MAX_PLUGINS = 32

function withPath(o: McdkOptions, target: McdkPathTarget, path: string): Result<McdkOptions> {
  if (target === 'skin') return ok({ ...o, player: { ...o.player, skin: path } })
  if (o.plugins.length >= MAX_PLUGINS) {
    return fail('invalid', `最多声明 ${MAX_PLUGINS} 个插件`, {
      code: 'too_many_plugins',
      params: { limit: MAX_PLUGINS }
    })
  }
  const plugin = {
    key: randomBytes(4).toString('hex'),
    path,
    enable: true,
    id: '',
    priority: 0,
    config: '{}'
  }
  return ok({ ...o, plugins: [...o.plugins, plugin] })
}

export function createMcdkOptions(deps: McdkOptionsDeps): McdkOptionsService {
  const save = async (next: McdkOptions): Promise<McdkOptions> => {
    await deps.store.write(next)
    deps.changed?.(next)
    return next
  }
  return {
    get: () => deps.store.read(),
    async update(input) {
      return save(acceptInput(await deps.store.read(), input))
    },
    async choose(target) {
      const chosen = await deps.choose(target)
      if (!isOk(chosen)) return chosen
      const next = withPath(await deps.store.read(), target, chosen.value)
      return isOk(next) ? ok(await save(next.value)) : next
    },
    reset: () => save(defaultMcdkOptions()),
    async launch() {
      const options = await deps.store.read()
      return {
        config: configOf(options),
        hotReload: wantsHotReload(options),
        background: options.background
      }
    }
  }
}
