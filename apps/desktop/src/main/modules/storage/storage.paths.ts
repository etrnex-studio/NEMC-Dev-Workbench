/** 存储根目录的来源与路径比较：设置里指定的位置，没有时为资源库；比较时 Windows 不区分大小写。 */
import { isAbsolute, relative, resolve } from 'node:path'
import { ok, type Result } from '@workbench/shared'

export interface RootDeps {
  readonly settings: { get(): Promise<{ storageRoot: string | null }> }
  readonly libraryRoot: () => Promise<Result<string>>
}

/** 当前的存储根目录；测试数据与开发套件都在它下面。 */
export const storageRootOf = (deps: RootDeps) => async (): Promise<Result<string>> => {
  const custom = (await deps.settings.get()).storageRoot
  return custom ? ok(custom) : deps.libraryRoot()
}

const normalize = (path: string): string => {
  const full = resolve(path)
  return process.platform === 'win32' ? full.toLowerCase() : full
}

export const samePath = (a: string, b: string): boolean => normalize(a) === normalize(b)

/** child 是否就是 parent 或在它里面。 */
export function isWithin(parent: string, child: string): boolean {
  const rel = relative(normalize(parent), normalize(child))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}
