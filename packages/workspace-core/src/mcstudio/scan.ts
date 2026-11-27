import { join, resolve } from 'node:path'
import { dirNames, hasEntry } from '../dir-entries'
import type { FileSystemPort } from '../ports'
import { mapWorkType, parseWorkConfig, type WorkConfig, type WorkTypeMapping } from './work-config'

/** 导入 MC Studio 作品时不复制的编辑器文件，见 docs/architecture/project-management.md §5.4。 */
export const MC_STUDIO_SKIP: readonly string[] = [
  'work.mcscfg',
  'studio.json',
  '.mcs',
  '.unSaveMark',
  'edit.log'
]

export interface WorkCandidate {
  /** work.mcscfg 所在目录。 */
  configDir: string
  /** 作品内容目录：CustomWorkDir 存在时为它，否则同 configDir。 */
  contentDir: string
  config: WorkConfig
  mapped: WorkTypeMapping
  /** 官方编辑器中有未保存的改动。 */
  unsavedChanges: boolean
  /** 配置了 CustomWorkDir 但目录不存在。 */
  customDirMissing: boolean
  /** 内容目录已是 Git 仓库（根目录有 .git）。 */
  hasGit: boolean
}

interface Walk {
  readonly fs: FileSystemPort
  readonly hits: string[]
}

const CONFIG_FILE = 'work.mcscfg'
const UNSAVED_MARK = '.unSaveMark'
const SKIP_DIRS = new Set(['.git', 'node_modules', '.mcs'])
const MAX_DEPTH = 8
const MAX_HITS = 2000

/** 不依赖官方的目录结构：直接含 work.mcscfg 的目录即为作品，不再进入其子目录。 */
async function walk(state: Walk, dir: string, depth: number): Promise<void> {
  if (state.hits.length >= MAX_HITS) return
  const entries = await state.fs.list(dir)
  if (!entries) return
  if (hasEntry(entries, CONFIG_FILE, 'file')) {
    state.hits.push(dir)
    return
  }
  if (depth >= MAX_DEPTH) return
  for (const name of dirNames(entries, SKIP_DIRS)) await walk(state, join(dir, name), depth + 1)
}

async function toCandidate(fs: FileSystemPort, configDir: string): Promise<WorkCandidate | null> {
  const text = await fs.readText(join(configDir, CONFIG_FILE))
  const config = text === null ? null : parseWorkConfig(text)
  if (!config) return null
  const custom = config.customWorkDir ? resolve(configDir, config.customWorkDir) : null
  const customExists = custom !== null && (await fs.list(custom)) !== null
  const contentDir = custom !== null && customExists ? custom : configDir
  const unsavedChanges =
    (await fs.exists(join(contentDir, UNSAVED_MARK))) ||
    (await fs.exists(join(configDir, UNSAVED_MARK)))
  return {
    configDir,
    contentDir,
    config,
    mapped: mapWorkType(config),
    unsavedChanges,
    customDirMissing: custom !== null && !customExists,
    hasGit:
      (await fs.exists(join(contentDir, '.git'))) ||
      (await fs.list(join(contentDir, '.git'))) !== null
  }
}

/** 在 root 下递归查找 MC Studio 作品；无法解析的 work.mcscfg 跳过。 */
export async function scanWorks(root: string, fs: FileSystemPort): Promise<WorkCandidate[]> {
  const state: Walk = { fs, hits: [] }
  await walk(state, root, 0)
  const out: WorkCandidate[] = []
  for (const dir of state.hits) {
    const candidate = await toCandidate(fs, dir)
    if (candidate) out.push(candidate)
  }
  return out
}
