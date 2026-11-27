import { onBeforeUnmount, ref, type Ref } from 'vue'
import { isOk, type Result } from '@workbench/shared'
import { PERF_ACTIVE_STATES, type PerfJob } from '../../../../../shared/dto/logs'
import { useRequest } from '../../../composables/use-request'
import { logsApi } from '../logs-api'

const ACTIVE: ReadonlySet<string> = new Set(PERF_ACTIVE_STATES)
const POLL_MS = 1000

/** Native 性能分析：检查可用性、开始采集、跟踪状态直到完成；结果保存在项目里，由 usePerfResults 读取。 */
export function usePerf(sourceId: Ref<string | null>) {
  const { failureText } = useRequest()
  const job = ref<PerfJob | null>(null)
  const error = ref<string | null>(null)
  const unavailable = ref<string | null>(null)
  const busy = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  /** 失败时把原因记到 error，结果为 null。 */
  async function call<T>(request: (id: string) => Promise<Result<T>>): Promise<T | null> {
    if (!sourceId.value) return null
    const done = await request(sourceId.value)
    error.value = isOk(done) ? null : failureText(done)
    return isOk(done) ? done.value : null
  }

  /** Native 性能分析在这台机器上能不能用（缺少组件时给出原因）。 */
  async function check(): Promise<void> {
    const doctor = await call(logsApi.perfDoctor)
    unavailable.value = doctor && !doctor.available ? (doctor.reason ?? '') : null
  }

  async function poll(): Promise<void> {
    const current = job.value
    if (!current || !ACTIVE.has(current.state)) return
    job.value = (await call((id) => logsApi.perfStatus(id, current.id))) ?? current
    if (ACTIVE.has(job.value.state)) timer = setTimeout(() => void poll(), POLL_MS)
  }

  async function start(seconds: number): Promise<void> {
    busy.value = true
    try {
      job.value = await call((id) => logsApi.perfStart(id, seconds))
      timer = setTimeout(() => void poll(), POLL_MS)
    } finally {
      busy.value = false
    }
  }

  async function stop(): Promise<void> {
    const current = job.value
    if (!current) return
    job.value = (await call((id) => logsApi.perfStop(id, current.id))) ?? current
    void poll()
  }

  onBeforeUnmount(() => clearTimeout(timer))

  return {
    job,
    error,
    unavailable,
    busy,
    running: () => job.value !== null && ACTIVE.has(job.value.state),
    check,
    start,
    stop
  }
}
