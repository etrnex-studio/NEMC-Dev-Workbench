import { ref, shallowRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import { isOk, type Failure, type Result } from '@workbench/shared'

/** 平台失败没有对应说明时，按类别显示的说明。 */
const KIND_KEYS: Readonly<Partial<Record<Failure['kind'], string>>> = {
  unauthenticated: 'errors.unauthenticated',
  unknown: 'errors.unknown',
  internal: 'errors.internal'
}

/** 要说明的失败：IPC 调用的失败，或记在数据里的失败（没有类别）。 */
type FailureLike = Pick<Failure, 'message' | 'code' | 'params'> & { kind?: Failure['kind'] }

/**
 * 统一的请求与提示。失败的说明依次取：取消操作不提示；平台或工具的业务拒绝显示原文；
 * 失败码有本地化说明时用它（填入 params）；平台失败按类别说明；其余显示主进程给出的原文。
 */
export function useRequest() {
  const message = useMessage()
  const { t, te } = useI18n()

  function failureText(failure: FailureLike): string | null {
    if (failure.code === 'cancelled') return null
    if (failure.kind === 'rejected') return failure.message || t('errors.unknown')
    const codeKey = failure.code ? `errors.codes.${failure.code}` : ''
    if (codeKey && te(codeKey)) return t(codeKey, { ...failure.params })
    const kindKey = failure.kind ? KIND_KEYS[failure.kind] : undefined
    if (kindKey) return t(kindKey)
    return failure.message || t('errors.unknown')
  }

  async function run<T>(call: () => Promise<Result<T>>, success?: string): Promise<T | undefined> {
    const result = await call()
    if (isOk(result)) {
      if (success) message.success(success)
      return result.value
    }
    const text = failureText(result)
    if (text) message.error(text)
    return undefined
  }

  return { run, failureText }
}

/** 自动加载的相同错误在提示显示期间只弹一次，避免同页多个卡片同时失败时刷屏。 */
const LOADER_ERROR_DEDUP_MS = 3000
const recentLoaderErrors = new Map<string, number>()

function shouldShowLoaderError(text: string): boolean {
  const now = Date.now()
  const last = recentLoaderErrors.get(text)
  if (last !== undefined && now - last < LOADER_ERROR_DEDUP_MS) return false
  if (recentLoaderErrors.size > 20) recentLoaderErrors.clear()
  recentLoaderErrors.set(text, now)
  return true
}

/**
 * 列表与详情的加载状态；load 返回 false 表示失败（未登录由页内占位承载不弹提示，其余失败短时去重后提示）。
 * 只采用最后一次 load 的结果：更早的响应与 reset（切换账号）之前发出的响应直接丢弃、不提示，
 * 它们的 load 跟随最后一次的结果。
 */
export function useLoader<T>(call: () => Promise<Result<T>>) {
  const message = useMessage()
  const { failureText } = useRequest()
  const data = shallowRef<T | null>(null) as Ref<T | null>
  const loading = ref(false)
  const failed = ref(false)
  const loaded = ref(false)
  let generation = 0
  let latest: Promise<boolean> = Promise.resolve(false)

  function notifyFailure(failure: Failure): void {
    if (failure.code === 'signed_out') return
    const text = failureText(failure)
    if (text && shouldShowLoaderError(text)) message.error(text)
  }

  async function fetch(current: number): Promise<boolean> {
    try {
      const result = await call()
      if (current !== generation) return await latest
      loaded.value = true
      if (isOk(result)) {
        data.value = result.value
        failed.value = false
        return true
      }
      failed.value = true
      notifyFailure(result)
      return false
    } finally {
      if (current === generation) loading.value = false
    }
  }

  function load(): Promise<boolean> {
    loading.value = true
    failed.value = false
    latest = fetch(++generation)
    return latest
  }

  /** 清空数据并丢弃进行中的请求。 */
  function reset(): void {
    generation += 1
    latest = Promise.resolve(false)
    data.value = null
    loading.value = false
    failed.value = false
    loaded.value = false
  }

  return { data, loading, failed, loaded, load, reset }
}
