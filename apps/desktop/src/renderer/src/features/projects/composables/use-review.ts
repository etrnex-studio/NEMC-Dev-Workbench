import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useMessage } from 'naive-ui'
import { isOk } from '@workbench/shared'
import type { PythonEnvStatus } from '../../../../../shared/dto/python-env'
import type { ReviewFinding, ReviewProgress, ReviewResult } from '../../../../../shared/dto/review'
import { useRequest } from '../../../composables/use-request'
import { projectsApi } from '../projects-api'

/** 不是这一页发起的审查（离开后回来、由 Agent 发起）没有完成通知，运行期间按这个间隔重新读取状态。 */
const POLL_MS = 1500

/** 一个项目的审查状态：读取、轮询与清空；换项目或离开页面时 generation 加一，之前的响应直接丢弃。 */
function reviewSession(projectId: Readonly<Ref<string>>) {
  const { run } = useRequest()
  const last = ref<ReviewResult | null>(null)
  const running = ref<ReviewProgress | null>(null)
  const loaded = ref(false)
  const cancelling = ref(false)
  /** owned：正在等待这一页发起的 review:start 返回，进度由它负责收尾。 */
  const flags = { generation: 0, owned: false }
  let timer: ReturnType<typeof setTimeout> | null = null

  function stopPolling(): void {
    if (timer) clearTimeout(timer)
    timer = null
  }

  function schedulePoll(): void {
    stopPolling()
    if (running.value && !flags.owned) timer = setTimeout(() => void refresh(), POLL_MS)
  }

  async function refresh(): Promise<void> {
    const current = flags.generation
    const state = await run(() => projectsApi.reviewState(projectId.value))
    if (current !== flags.generation) return
    loaded.value = true
    if (!state) return
    last.value = state.last
    if (!flags.owned) running.value = state.running
    if (!running.value) cancelling.value = false
    schedulePoll()
  }

  function reset(): void {
    flags.generation += 1
    flags.owned = false
    stopPolling()
    last.value = null
    running.value = null
    loaded.value = false
    cancelling.value = false
  }

  return { last, running, loaded, cancelling, flags, refresh, reset, schedulePoll }
}

/** 模拟审查：当前进度与上次结果、开始与取消、在编辑器中打开结果所在的文件；只采用当前项目的进度事件。 */
export function useReview(projectId: Readonly<Ref<string>>) {
  const { run, failureText } = useRequest()
  const message = useMessage()
  const session = reviewSession(projectId)
  const { last, running, cancelling, flags } = session

  /** 取消时不提示；其他失败（例如另一个项目正在审查）提示后重新读取状态。 */
  async function start(): Promise<void> {
    if (running.value) return
    const current = flags.generation
    const id = projectId.value
    flags.owned = true
    running.value = { projectId: id, stage: 'package', ratio: null, detail: null }
    const result = await projectsApi.reviewStart(id)
    if (current !== flags.generation) return
    flags.owned = false
    running.value = null
    cancelling.value = false
    if (isOk(result)) return void (last.value = result.value)
    const text = result.code === 'review_cancelled' ? null : failureText(result)
    if (text) message.error(text)
    await session.refresh()
  }

  async function cancel(): Promise<void> {
    cancelling.value = true
    const done = await run(() => projectsApi.reviewCancel(projectId.value))
    if (done === undefined) cancelling.value = false
  }

  function openFile(f: ReviewFinding): void {
    const file = f.projectFile
    if (file) void run(() => projectsApi.reviewOpenFile(projectId.value, file, f.line))
  }

  const off = projectsApi.onReviewProgress((progress) => {
    if (progress.projectId !== projectId.value) return
    running.value = progress
    session.schedulePoll()
  })

  watch(projectId, () => (session.reset(), void session.refresh()), { immediate: true })
  onBeforeUnmount(() => {
    off()
    session.reset()
  })

  return {
    last,
    running,
    loaded: session.loaded,
    cancelling,
    start,
    cancel,
    openFile,
    openDoc: (url: string) => void run(() => projectsApi.openExternal(url))
  }
}

/** 审查前显示的 Python 环境：只读取检测结果。 */
export function usePythonStatus() {
  const { run } = useRequest()
  const status = ref<PythonEnvStatus | null>(null)
  const loaded = ref(false)
  async function load(): Promise<void> {
    status.value = (await run(projectsApi.pythonStatus)) ?? null
    loaded.value = true
  }
  return { status, loaded, load }
}
