/** Python 环境卡片的模块列表：每行的状态与可执行的动作。 */
import type { PythonEnvStatus, PythonModule } from '../../../../../shared/dto/python-env'
import type { InstallTask } from '../composables/use-python-env'

export interface ModuleRow {
  readonly task: InstallTask
  readonly name: string
  readonly version: string | null
  readonly state: PythonModule['state'] | 'running'
  readonly error: string | null
  /** 安装的固定版本；null 为最新版。 */
  readonly target: string | null
  /** 没有可执行的动作时为 null。 */
  readonly action: 'install' | 'update' | null
  readonly locked: boolean
}

/** 没有 pip 时列表最前面多出的一行。 */
const PIP: Omit<ModuleRow, 'locked'> = {
  task: 'pip',
  name: 'pip',
  version: null,
  state: 'missing',
  error: null,
  target: null,
  action: 'install'
}

/** 没有安装时为安装；pylint 不是校准的版本，或装最新版的模块已安装时为更新。 */
function actionOf(m: PythonModule): ModuleRow['action'] {
  if (m.state === 'missing' || m.state === 'unknown') return 'install'
  return m.state === 'outdated' || m.target === null ? 'update' : null
}

/** 没有确认过的 2.7、正在检测或安装，或要用 pip 而这个 Python 没有 pip 时锁定。 */
export function moduleRows(
  status: PythonEnvStatus,
  o: { readonly installing: InstallTask | null; readonly busy: boolean }
): ModuleRow[] {
  const usable = status.state === 'ready' || status.state === 'incomplete'
  const free = usable && !o.busy && o.installing === null
  const pip = status.pip === false ? [PIP] : []
  const modules = status.modules.map((m) => ({ ...m, task: m.id, action: actionOf(m) }))
  return [...pip, ...modules].map(({ task, name, version, state, error, target, action }) => ({
    task,
    name,
    version,
    state: o.installing === task ? 'running' : state,
    error,
    target,
    action,
    locked: !free || (task !== 'pip' && status.pip === false)
  }))
}
