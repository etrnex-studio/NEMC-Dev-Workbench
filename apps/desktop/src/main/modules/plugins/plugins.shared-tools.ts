/** 插件共享工具池查询与安装动作封装。 */
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type { PluginSharedToolView } from '../../../shared/dto/plugins'
import type { InternalCore } from './plugins.core'
import { commitSharedToolArchive, listSharedToolsView } from './storage'

export type SharedToolsInput =
  | { readonly action: 'list' }
  | {
      readonly action: 'install'
      readonly toolId: string
      readonly version: string
      readonly sha256: string
      readonly archivePath?: string
    }

async function installSharedToolAction(params: {
  readonly core: InternalCore
  readonly input: Extract<SharedToolsInput, { readonly action: 'install' }>
  readonly paths: { readonly baseRoot: string; readonly tmpRoot: string }
  readonly refs: readonly { id: string; version: string; sha256: string; pluginId: string }[]
}): Promise<Result<readonly PluginSharedToolView[]>> {
  const { core, input, paths, refs } = params
  let archivePath = input.archivePath?.trim()
  if (!archivePath) {
    const picked = await core.deps.dialogs.chooseArchive()
    if (!isOk(picked) || !picked.value.trim()) {
      return fail('invalid', '未找到可用的共享工具安装包', { code: 'shared_tool_not_found' })
    }
    archivePath = picked.value
  }
  const committed = await commitSharedToolArchive({
    baseRoot: paths.baseRoot,
    tmpRoot: paths.tmpRoot,
    toolId: input.toolId,
    version: input.version,
    expectedSha256: input.sha256,
    archivePath,
    reuseIfVerified: true,
    now: core.now
  })
  return isOk(committed) ? ok(await listSharedToolsView(paths.baseRoot, refs)) : committed
}

export function createSharedToolsAction(core: InternalCore): {
  sharedTools(input: SharedToolsInput): Promise<Result<readonly PluginSharedToolView[]>>
} {
  return {
    async sharedTools(input) {
      const [paths, state] = await Promise.all([core.getPaths(), core.stateStore.read()])
      const refs: { id: string; version: string; sha256: string; pluginId: string }[] = []
      for (const record of Object.values(state.plugins)) {
        const loaded = await core.getPlugin(record.id)
        for (const tool of loaded?.manifest.contributes?.sharedTools ?? []) {
          refs.push({ ...tool, pluginId: record.id })
        }
      }
      const list = await listSharedToolsView(paths.baseRoot, refs)
      if (input.action === 'list') return ok(list)
      const hit = list.find(
        (t) =>
          t.id === input.toolId &&
          t.version === input.version &&
          t.sha256 === input.sha256.toLowerCase() &&
          t.installed
      )
      return hit ? ok(list) : installSharedToolAction({ core, input, paths, refs })
    }
  }
}
