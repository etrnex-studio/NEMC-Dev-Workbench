import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PythonEnvStatus, PythonModuleId } from '../../../../../shared/dto/python-env'
import { useRequest } from '../../../composables/use-request'
import { subscribe } from '../../../ipc/client'
import { toolsApi } from '../tools-api'

/** 一个模块，或 pip 本身（ensurepip）。 */
export type InstallTask = PythonModuleId | 'pip'

/** 输出框保留的行数。 */
const MAX_LINES = 400

/** Python 环境：读取检测结果，重新检测、选择 python.exe 或恢复自动检测，用它的 pip 安装模块。 */
export function usePythonEnv() {
  const { run } = useRequest()
  const { t } = useI18n()
  const status = ref<PythonEnvStatus | null>(null)
  const busy = ref(false)
  /** 正在运行的安装，同一时间只有一个。 */
  const installing = ref<InstallTask | null>(null)
  /** 安装的输出：进行中与失败后显示；成功、开始新的安装或重新检测时清空。 */
  const output = ref<string[]>([])
  const off = subscribe('python-env:install-output', ({ line }) => {
    output.value.push(line)
    if (output.value.length > MAX_LINES) output.value.splice(0, output.value.length - MAX_LINES)
  })
  onBeforeUnmount(off)

  async function apply(call: () => ReturnType<typeof toolsApi.pythonStatus>): Promise<void> {
    busy.value = true
    try {
      const next = await run(call)
      if (next && call !== toolsApi.pythonStatus) output.value = []
      status.value = next ?? status.value
    } finally {
      busy.value = false
    }
  }

  /** 失败时主进程也已重新检测，这里读取它的结果。 */
  async function install(task: InstallTask, name: string): Promise<void> {
    installing.value = task
    output.value = []
    try {
      const call = task === 'pip' ? toolsApi.pythonEnsurePip : () => toolsApi.pythonInstall(task)
      const next = await run(call, t('settings.python.installed', { name }))
      if (next) output.value = []
      status.value = next ?? (await run(toolsApi.pythonStatus)) ?? status.value
    } finally {
      installing.value = null
    }
  }

  return {
    status,
    busy,
    installing,
    output,
    load: () => apply(toolsApi.pythonStatus),
    detect: () => apply(toolsApi.pythonDetect),
    choose: () => apply(toolsApi.pythonChoose),
    reset: () => apply(toolsApi.pythonReset),
    install,
    cancel: () => void run(toolsApi.pythonCancelInstall)
  }
}
