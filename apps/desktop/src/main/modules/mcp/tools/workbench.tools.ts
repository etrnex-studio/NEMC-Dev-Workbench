/** 工作台总体状态：平台账号、资源库、MCDK、开发包与 Tracy，Agent 开始工作前先看一眼。 */
import { isOk, ok, type Result } from '@workbench/shared'
import type { AccountsView } from '../../../../shared/dto/accounts'
import type { DevPacksOverview } from '../../../../shared/dto/devpacks'
import { defineTool } from './define'

function accountOf(result: Result<AccountsView>) {
  if (!isOk(result)) return null
  const active = result.value.accounts.find((a) => a.id === result.value.activeId)
  if (!active) return { signedIn: false }
  return {
    signedIn: true,
    name: active.name,
    state: active.session.state,
    restriction: active.session.restriction ?? null,
    demo: active.method === 'demo'
  }
}

function devpacksOf(result: Result<DevPacksOverview>) {
  if (!isOk(result) || !result.value.supported) return null
  return {
    default: result.value.defaultVersion?.version ?? null,
    versions: result.value.versions.map((v) => ({ version: v.version, status: v.status }))
  }
}

export const workbenchStatus = defineTool({
  name: 'workbench_status',
  group: 'workbench',
  risk: 'read',
  title: '工作台状态',
  description:
    '读取 NEMC Workbench 的总体状态：版本、开发者平台的当前账号与登录状态、资源库位置、MCDK（路径、版本、是否支持多开与性能分析）、本机开发包版本与默认版本、Tracy Profiler。开始任务前先调用一次，确认需要的前置条件都在。',
  input: {},
  async run(_args, { call }) {
    const [info, accounts, library, mcdk, devpacks, tracy] = await Promise.all([
      call('app:get-info', null),
      call('accounts:list', null),
      call('library:status', null),
      call('mcdk:status', null),
      call('devpacks:overview', null),
      call('tracy:status', null)
    ])
    return ok({
      version: isOk(info) ? info.value.version : null,
      platformAccount: accountOf(accounts),
      library: isOk(library)
        ? { path: library.value.path, configured: library.value.configured }
        : null,
      mcdk: isOk(mcdk) ? mcdk.value : null,
      devpacks: devpacksOf(devpacks),
      tracy: isOk(tracy) ? { state: tracy.value.state, path: tracy.value.path } : null
    })
  }
})

export const storageOverview = defineTool({
  name: 'storage_overview',
  group: 'workbench',
  risk: 'read',
  title: '存储空间概览',
  description:
    '读取工作台存储根目录的位置、是否自定义位置，以及开发测试数据、开发套件、运行日志与缓存的磁盘占用统计。',
  input: {},
  run: async (_args, { call }) => call('storage:overview', null)
})
