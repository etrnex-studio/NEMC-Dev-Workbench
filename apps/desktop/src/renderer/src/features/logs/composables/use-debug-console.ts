import { ref, type Ref } from 'vue'
import { isOk } from '@workbench/shared'
import type { CodeRunResult, CodeSide } from '../../../../../shared/dto/logs'
import { useRequest } from '../../../composables/use-request'
import { logsApi } from '../logs-api'

/** 快捷指令：常用代码与执行端。 */
interface Snippet {
  readonly name: string
  readonly code: string
  readonly side: CodeSide
}

export interface RunEntry extends CodeRunResult {
  readonly id: number
  readonly side: CodeSide
  readonly code: string
  readonly at: number
}

const SNIPPETS_KEY = 'nw.logs.snippets'
const MAX_SNIPPETS = 50
const MAX_RESULTS = 100
const NAME_MAX = 40

const isSnippet = (v: unknown): v is Snippet =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as Snippet).name === 'string' &&
  typeof (v as Snippet).code === 'string' &&
  ((v as Snippet).side === 'client' || (v as Snippet).side === 'server')

/** 快捷指令记在本机；读写失败时当作没有，不影响执行。 */
function loadSnippets(): Snippet[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SNIPPETS_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isSnippet).slice(0, MAX_SNIPPETS) : []
  } catch {
    return []
  }
}

function storeSnippets(list: readonly Snippet[]): void {
  try {
    localStorage.setItem(SNIPPETS_KEY, JSON.stringify(list))
  } catch {
    // 记不住快捷指令不影响执行
  }
}

/** 快捷指令的名称：代码的第一行非空内容。 */
const nameOf = (code: string): string =>
  (code.split('\n').find((l) => l.trim()) ?? '').trim().slice(0, NAME_MAX)

/** 快捷指令：保存（同名覆盖，名称取第一行）、删除与取用。 */
function useSnippets(code: Ref<string>, side: Ref<CodeSide>) {
  const snippets = ref<Snippet[]>(loadSnippets())
  const update = (next: Snippet[]): void => {
    snippets.value = next.slice(0, MAX_SNIPPETS)
    storeSnippets(snippets.value)
  }
  return {
    snippets,
    saveSnippet(): void {
      const name = nameOf(code.value)
      if (!name) return
      const rest = snippets.value.filter((s) => s.name !== name)
      update([{ name, code: code.value, side: side.value }, ...rest])
    },
    removeSnippet: (name: string): void => update(snippets.value.filter((s) => s.name !== name)),
    useSnippet(s: Snippet): void {
      code.value = s.code
      side.value = s.side
    }
  }
}

/** 等窗口大小变化（resize 事件）；超过 wait 毫秒没有变化也继续。 */
function nextResize(wait = 400): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => {
      window.removeEventListener('resize', done)
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(done, wait)
    window.addEventListener('resize', done)
  })
}

/** 请主进程加宽或收回窗口；改了大小时等到新尺寸生效的那一帧再返回。 */
async function resizeWindow(open: boolean): Promise<void> {
  const resized = nextResize()
  const done = await logsApi.debugPanel(open)
  if (isOk(done) && done.value.resized) await resized
}

/**
 * 动态调试面板：执行端、代码、执行结果与快捷指令。
 * 打开：先加宽窗口，在新尺寸生效的那一帧再让出列并滑入面板；收起：面板滑出时仍保留它的列，
 * 滑出结束后收回窗口，窗口变窄的那一帧再释放列，日志区域始终不被挤压。
 */
export function useDebugConsole(sourceId: Ref<string | null>) {
  const { failureText } = useRequest()
  const open = ref(false)
  /** 面板离场到窗口收回之间仍保留它的列。 */
  const reserved = ref(false)
  const side = ref<CodeSide>('client')
  const code = ref('')
  const running = ref(false)
  const results = ref<RunEntry[]>([])
  let serial = 0

  async function setOpen(next: boolean): Promise<void> {
    if (next === open.value || reserved.value) return
    if (next) {
      await resizeWindow(true)
      open.value = true
      return
    }
    reserved.value = true
    open.value = false
  }

  /** 面板滑出结束（Transition 的 after-leave）。 */
  async function afterLeave(): Promise<void> {
    await resizeWindow(false)
    reserved.value = false
  }

  async function execute(): Promise<void> {
    const id = sourceId.value
    const text = code.value
    if (!id || !text.trim() || running.value) return
    running.value = true
    const at = Date.now()
    try {
      const done = await logsApi.execute(id, text, side.value)
      const result: CodeRunResult = isOk(done)
        ? done.value
        : { ok: false, output: failureText(done) ?? '', durationMs: Date.now() - at }
      const entry = { ...result, id: ++serial, side: side.value, code: text, at }
      results.value = [entry, ...results.value].slice(0, MAX_RESULTS)
    } finally {
      running.value = false
    }
  }

  return {
    open,
    reserved,
    afterLeave,
    side,
    code,
    running,
    results,
    setOpen,
    execute,
    ...useSnippets(code, side),
    clearResults: () => void (results.value = [])
  }
}

export type DebugConsole = ReturnType<typeof useDebugConsole>
