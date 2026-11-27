import { constants, copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { normalizeRelativePath } from '../relative-path'

export interface CopyPlannedOptions {
  readonly from: string
  readonly to: string
  /** 相对路径，通常来自 planFiles。 */
  readonly files: readonly string[]
  readonly dirs: readonly string[]
  readonly onProgress?: (done: number, total: number) => void
}

/** 拆成路径段；绝对路径、含 `..` 或指向根本身的路径一律拒绝。 */
function segments(path: string): string[] {
  const normalized = normalizeRelativePath(path)
  if (normalized === null || normalized === '.') {
    throw new Error(`拒绝复制不安全的路径：${path}`)
  }
  return normalized.split('/')
}

/**
 * 按计划从 from 复制到 to；先校验全部路径，有一条不安全就不复制任何文件。
 * 目标已存在同名文件时失败，不覆盖。
 */
export async function copyPlanned(options: CopyPlannedOptions): Promise<void> {
  const files = options.files.map(segments)
  const dirs = options.dirs.map(segments)
  const created = new Set<string>()
  const ensureDir = async (dir: string): Promise<void> => {
    if (created.has(dir)) return
    await mkdir(dir, { recursive: true })
    created.add(dir)
  }
  await ensureDir(options.to)
  for (const dir of dirs) await ensureDir(join(options.to, ...dir))
  let done = 0
  for (const file of files) {
    await ensureDir(join(options.to, ...file.slice(0, -1)))
    await copyFile(join(options.from, ...file), join(options.to, ...file), constants.COPYFILE_EXCL)
    done += 1
    options.onProgress?.(done, files.length)
  }
}
