import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

export interface TempTree {
  readonly root: string
  cleanup(): Promise<void>
}

/** 按 { 相对路径: 内容 } 写入文件；以 / 结尾的键表示空目录。 */
export async function writeTree(
  root: string,
  files: Readonly<Record<string, string>>
): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, ...path.split('/'))
    if (path.endsWith('/')) {
      await mkdir(target, { recursive: true })
      continue
    }
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, content)
  }
}

/** 在系统临时目录中生成测试用的目录树。 */
export async function makeTree(files: Readonly<Record<string, string>> = {}): Promise<TempTree> {
  const root = await mkdtemp(join(tmpdir(), 'workspace-core-'))
  await writeTree(root, files)
  return { root, cleanup: () => rm(root, { recursive: true, force: true }) }
}

/** 最小的 manifest.json 文本。 */
export function manifestText(moduleType: string, uuid: string, name = 'pack'): string {
  return JSON.stringify({
    format_version: 2,
    header: { name, description: '', uuid, version: [1, 0, 0] },
    modules: [{ type: moduleType, uuid: `${uuid.slice(0, -1)}f`, version: [1, 0, 0] }]
  })
}
