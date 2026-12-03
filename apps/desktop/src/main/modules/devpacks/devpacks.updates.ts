/**
 * 本机能判断的更新状态（官方最新版本无法获取：官方版本列表需要官方工作站内部生成的请求令牌）：
 * 版本目录的 current.json 与 patch.json 不一致时更新尚未完成；gamecache\x64_mc 中的压缩包表示正在下载。
 */
import { readdir, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { fingerprintManifestText, MANIFEST, type Md5TableFingerprint } from './devpacks.manifest'
import { isVersionName } from './devpacks.version'

export const INSTALLED = 'current.json'

async function fingerprintFile(file: string): Promise<Md5TableFingerprint | null> {
  const text = await readFile(file, 'utf8').catch(() => null)
  return text === null ? null : fingerprintManifestText(text)
}

function sameFingerprint(a: Md5TableFingerprint, b: Md5TableFingerprint): boolean {
  return (
    a.count === b.count &&
    a.xor1 === b.xor1 &&
    a.xor2 === b.xor2 &&
    a.sum1 === b.sum1 &&
    a.sum2 === b.sum2
  )
}

/**
 * 官方工作站的版本：patch.json 是目标清单，current.json 是已经装好的清单，两者的 md5 表不同说明更新还没有完成。
 * 通过紧凑指纹比对，避免两份数 MB 大表同时常驻 V8 堆；缺少任一清单时按已完成处理。
 */
export async function updateIncomplete(
  dir: string,
  targetFp?: Md5TableFingerprint | null
): Promise<boolean> {
  const target = targetFp !== undefined ? targetFp : await fingerprintFile(join(dir, MANIFEST))
  if (!target) return false
  const installed = await fingerprintFile(join(dir, INSTALLED))
  if (!installed) return false
  return !sameFingerprint(target, installed)
}

/** 官方工作站正在下载的版本：下载目录 gamecache\x64_mc 中以版本号命名的压缩包。 */
export async function downloadingVersions(downloadPath: string): Promise<string[]> {
  const names = await readdir(join(downloadPath, 'gamecache', 'x64_mc')).catch(() => [] as string[])
  return names
    .filter((name) => name.toLowerCase().endsWith('.zip'))
    .map((name) => basename(name, '.zip'))
    .filter(isVersionName)
}
