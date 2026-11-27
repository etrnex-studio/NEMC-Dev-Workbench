/** 下载压缩包并安装到 <root>/<name>：先解到同盘的临时目录，成功后再改名；结束时删除压缩包与临时目录。 */
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isOk, ok, type Result } from '@workbench/shared'
import type { FileDownloader } from './download-file'
import { removeTree } from './fs-tree'

/** 下载与解压由调用方注入（公开下载的会话、解压的上限由组合根决定）。 */
export interface ArchiveTools {
  readonly download: FileDownloader
  readonly extract: (zip: string, dest: string) => Promise<Result<number>>
}

export interface ArchiveInstall {
  readonly url: string
  /** 压缩包的 SHA256，下载时校验。 */
  readonly sha256: string
  readonly maxBytes: number
  readonly root: string
  /** 安装目录名（版本或标签）；已存在时覆盖。 */
  readonly name: string
  /** 写进安装目录的 install.json；不需要时省略。 */
  readonly record?: Readonly<Record<string, unknown>>
  readonly onProgress?: (received: number, total: number) => void
}

/** 返回安装目录。 */
export async function installArchive(
  tools: ArchiveTools,
  input: ArchiveInstall
): Promise<Result<string>> {
  const zip = join(input.root, `${input.name}.zip`)
  const staging = join(input.root, `.${input.name}.tmp`)
  const target = join(input.root, input.name)
  await mkdir(input.root, { recursive: true })
  const { url, sha256, maxBytes, onProgress } = input
  const got = await tools.download({ url, dest: zip, sha256, maxBytes, onProgress })
  if (!isOk(got)) return got
  try {
    await removeTree(staging)
    const extracted = await tools.extract(zip, staging)
    if (!isOk(extracted)) return extracted
    if (input.record) await writeFile(join(staging, 'install.json'), JSON.stringify(input.record))
    await removeTree(target)
    await rename(staging, target)
    return ok(target)
  } finally {
    await rm(zip, { force: true })
    await removeTree(staging)
  }
}
