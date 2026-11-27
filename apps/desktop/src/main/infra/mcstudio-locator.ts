import { access } from 'node:fs/promises'
import { join } from 'node:path'
import type { ProcessRunner } from './process-runner'
import { isDirectory } from './fs-probe'

/** 官方工作站（MC Studio）的下载目录；只读使用，工作台不改写其中的文件。 */
interface McStudioLocation {
  readonly downloadPath: string
  readonly source: 'registry' | 'drive'
  /** 官方工作站的安装目录（注册表 InstallLocation）；找不到时为 null。 */
  readonly installPath: string | null
}

export type McStudioLocator = () => Promise<McStudioLocation | null>

const REGISTRY_KEY = 'HKCU\\SOFTWARE\\Netease\\MCStudio'

/** `reg query` 的输出：`    DownloadPath    REG_SZ    <下载目录>`。 */
function parseRegValue(output: string, name: string): string | null {
  for (const line of output.split(/\r?\n/)) {
    const match = /^\s*(\S+)\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/.exec(line)
    if (match && match[1]?.toLowerCase() === name.toLowerCase()) return match[2] ?? null
  }
  return null
}

/**
 * 先读注册表的 DownloadPath，没有或目录不存在时查找各盘根目录的 MCStudioDownload。
 * 官方工作站只有 Windows 版，其他系统直接返回 null。
 */
export function createMcStudioLocator(run: ProcessRunner): McStudioLocator {
  return async () => {
    if (process.platform !== 'win32') return null
    const system = process.env['SystemRoot'] ?? 'C:\\Windows'
    const reg = await run(join(system, 'System32', 'reg.exe'), ['query', REGISTRY_KEY], {
      timeoutMs: 5000
    })
    const value = (name: string) => (reg.code === 0 ? parseRegValue(reg.stdout, name) : null)
    const install = value('InstallLocation')
    const installPath = install && (await isDirectory(install)) ? install : null
    const fromRegistry = value('DownloadPath')
    if (fromRegistry && (await isDirectory(fromRegistry)))
      return { downloadPath: fromRegistry, source: 'registry', installPath }
    for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
      const candidate = `${letter}:\\MCStudioDownload`
      const found = await access(`${letter}:\\`).then(
        () => isDirectory(candidate),
        () => false
      )
      if (found) return { downloadPath: candidate, source: 'drive', installPath }
    }
    return null
  }
}
