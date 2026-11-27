import { dirname, join } from 'node:path'
import type { ExecutableFinder, HostInfo } from './executables'
import { pathExists } from './fs-probe'

/** 找到 VS Code 的程序路径；没有安装时为 null。Windows 上返回 Code.exe（.cmd 不能不经 shell 运行）。 */
export type VsCodeLocator = () => Promise<string | null>

async function firstExisting(files: readonly string[]): Promise<string | null> {
  for (const file of files) if (await pathExists(file)) return file
  return null
}

function windowsCandidates(env: HostInfo['env']): string[] {
  const roots = [
    env['LOCALAPPDATA'] && join(env['LOCALAPPDATA'], 'Programs', 'Microsoft VS Code'),
    env['ProgramFiles'] && join(env['ProgramFiles'], 'Microsoft VS Code'),
    env['ProgramFiles(x86)'] && join(env['ProgramFiles(x86)'], 'Microsoft VS Code')
  ]
  // PATH 中的 bin\code.cmd 对应上一级目录的 Code.exe
  const fromPath = (env['PATH'] ?? env['Path'] ?? '')
    .split(';')
    .filter((dir) => /microsoft vs code[\\/]bin$/i.test(dir.replace(/[\\/]+$/, '')))
    .map((dir) => dirname(dir.replace(/[\\/]+$/, '')))
  return [...fromPath, ...roots]
    .filter((root): root is string => Boolean(root))
    .map((root) => join(root, 'Code.exe'))
}

/** 按 PATH 与常见安装位置查找；结果在进程内缓存，找不到时下次重新查找。 */
export function createVsCodeLocator(find: ExecutableFinder, host: HostInfo): VsCodeLocator {
  let cached: string | null = null
  return async () => {
    if (cached && (await pathExists(cached))) return cached
    if (host.platform === 'win32') cached = await firstExisting(windowsCandidates(host.env))
    else if (host.platform === 'darwin') {
      const app = '/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code'
      cached = (await pathExists(app)) ? app : ((await find('code', []))[0] ?? null)
    } else cached = (await find('code', ['/usr/bin', '/snap/bin']))[0] ?? null
    return cached
  }
}
