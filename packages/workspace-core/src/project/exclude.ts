/** 项目级统一忽略规则：结构扫描、打包收集、模拟审查与编辑器扫描共用同一份权威名单。 */

/** 不属于模组/世界交付内容的文件与目录：版本控制、工作台标记、MC Studio 运行残留与系统垃圾。 */
export const PACKAGE_SKIP: ReadonlySet<string> = new Set([
  '.git',
  '.mcwb',
  '.gitignore',
  '.gitattributes',
  '.gitkeep',
  '.github',
  '.vscode',
  '.idea',
  '.DS_Store',
  'Thumbs.db',
  'desktop.ini',
  'work.mcscfg',
  'studio.json',
  '.mcs',
  '.unSaveMark',
  'edit.log'
])

/** 结构扫描时跳过的通用非包目录（所有以 `.` 开头的隐藏目录也会自动跳过）。 */
export const STRUCTURE_IGNORED_DIRS: ReadonlySet<string> = new Set([
  'node_modules',
  '__pycache__',
  '__macosx',
  'db',
  'docs',
  'backup',
  'backups',
  'builds',
  'dist',
  'third_party'
])

/** 压缩包剥离纯外层包装壳时忽略的系统垃圾条目。 */
export const ARCHIVE_NOISE: ReadonlySet<string> = new Set([
  '__macosx',
  '.ds_store',
  'thumbs.db',
  'desktop.ini'
])

/** 世界根目录中属于工程文档或导出产物、不属于游戏世界的顶层条目。 */
const NOT_WORLD_DIRS: ReadonlySet<string> = new Set(['builds', 'docs'])
const NOT_WORLD_FILE =
  /^(readme|license|licence|changelog)(\..+)?$|\.(md|zip|mcworld|mcaddon|mcpack|mctemplate)$/i

export const isNotWorldTopEntry = (name: string): boolean =>
  NOT_WORLD_DIRS.has(name.toLowerCase()) || NOT_WORLD_FILE.test(name)

export const isIgnoredStructureDir = (name: string): boolean =>
  name.startsWith('.') || STRUCTURE_IGNORED_DIRS.has(name.toLowerCase())

/** 判断相对路径是否属于打包/编辑跳过的非项目内容（如 .git、.mcwb、编辑器残留等）。 */
export function isPackageSkipped(relPath: string): boolean {
  return relPath
    .split(/[\\/]+/)
    .filter(Boolean)
    .some((seg) => PACKAGE_SKIP.has(seg))
}
