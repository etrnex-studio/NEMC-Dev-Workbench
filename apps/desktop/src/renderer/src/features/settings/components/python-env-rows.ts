/** Python 环境卡片的模块列表：每行的状态与可执行的动作。 */
import type { PythonEnvStatus, PythonModule } from '../../../../../shared/dto/python-env'
import type { InstallTask } from '../composables/use-python-env'

export interface ModuleRow {
  readonly task: InstallTask
  readonly name: string
  readonly version: string | null
  readonly astroidVersion: string | null
  readonly state: PythonModule['state'] | 'running'
  readonly error: string | null
  /** 安装的固定版本；null 为最新版。 */
  readonly target: string | null
  /** 固定目标附带的 astroid 校准版本；无时为 null。 */
  readonly targetAstroid: string | null
  /** 没有可执行的动作时为 null。 */
  readonly action: 'install' | 'align' | 'update' | null
  readonly locked: boolean
}

/** 没有 pip 时列表最前面多出的一行。 */
const PIP: Omit<ModuleRow, 'locked'> = {
  task: 'pip',
  name: 'pip',
  version: null,
  astroidVersion: null,
  state: 'missing',
  error: null,
  target: null,
  targetAstroid: null,
  action: 'install'
}

/** 格式化版本与伴随 astroid 版本（如 1.9.3 / astroid 1.6.5）。 */
export function formatModuleSpec(version: string, astroid: string | null): string {
  return astroid ? `${version} / astroid ${astroid}` : version
}

/** 列表行显示的版本文本；未检测到版本时为 null。 */
export function formatModuleVersion(
  row: Pick<ModuleRow, 'version' | 'astroidVersion'>
): string | null {
  if (!row.version) return null
  return row.astroidVersion ? `${row.version} · astroid ${row.astroidVersion}` : row.version
}

/** 当固定版本模块处于未对齐状态时，返回目标版本文本用于提示横幅。 */
export function outdatedCalibrationTarget(status: PythonEnvStatus): string | null {
  if (status.state !== 'ready' && status.state !== 'incomplete') return null
  const m = status.modules.find((mod) => mod.state === 'outdated' && mod.target !== null)
  if (!m || !m.target) return null
  return `${m.name} ${formatModuleSpec(m.target, m.targetAstroid ?? null)}`
}

/** 没有安装时为安装；固定目标模块未对齐时为对齐；装最新版的模块已安装时为更新。 */
function actionOf(m: PythonModule): ModuleRow['action'] {
  if (m.state === 'missing' || m.state === 'unknown') return 'install'
  if (m.state === 'outdated') return m.target !== null ? 'align' : 'update'
  return m.target === null ? 'update' : null
}

/** 没有确认过的 2.7、正在检测或安装，或要用 pip 而这个 Python 没有 pip 时锁定。 */
export function moduleRows(
  status: PythonEnvStatus,
  o: { readonly installing: InstallTask | null; readonly busy: boolean }
): ModuleRow[] {
  const usable = status.state === 'ready' || status.state === 'incomplete'
  const free = usable && !o.busy && o.installing === null
  const pip = status.pip === false ? [PIP] : []
  const modules = status.modules.map((m) => ({
    task: m.id as InstallTask,
    name: m.name,
    version: m.version,
    astroidVersion: m.astroidVersion ?? null,
    state: m.state,
    error: m.error,
    target: m.target,
    targetAstroid: m.targetAstroid ?? null,
    action: actionOf(m)
  }))
  return [...pip, ...modules].map(
    ({ task, name, version, astroidVersion, state, error, target, targetAstroid, action }) => ({
      task,
      name,
      version,
      astroidVersion,
      state: o.installing === task ? 'running' : state,
      error,
      target,
      targetAstroid,
      action,
      locked: !free || (task !== 'pip' && status.pip === false)
    })
  )
}
