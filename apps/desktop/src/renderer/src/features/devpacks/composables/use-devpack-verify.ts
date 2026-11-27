import { onBeforeUnmount, ref, shallowRef } from 'vue'
import type {
  DevPackVerifyProgress,
  DevPackVerifyResult,
  DevPackVersion
} from '../../../../../shared/dto/devpacks'
import { devpacksApi } from '../devpacks-api'
import { useRequest } from '../../../composables/use-request'

/** 完整性校验：进度来自主进程事件；离开页面时取消正在进行的校验。failed 记录本次运行中校验未通过的版本。 */
export function useDevPackVerify() {
  const { run: call } = useRequest()
  const target = shallowRef<DevPackVersion | null>(null)
  const running = ref(false)
  const progress = shallowRef<DevPackVerifyProgress | null>(null)
  const result = shallowRef<DevPackVerifyResult | null>(null)
  const failed = shallowRef<ReadonlySet<string>>(new Set())

  const off = devpacksApi.onVerifyProgress((next) => {
    if (running.value && next.path === target.value?.path) progress.value = next
  })

  async function start(version: DevPackVersion): Promise<void> {
    if (running.value) return
    target.value = version
    result.value = null
    progress.value = { path: version.path, done: 0, total: version.fileCount ?? 0 }
    running.value = true
    try {
      result.value = (await call(() => devpacksApi.verify(version.path))) ?? null
      if (result.value && !result.value.cancelled) record(result.value)
    } finally {
      running.value = false
      progress.value = null
    }
  }

  function record({ path, mismatched, missing }: DevPackVerifyResult): void {
    const next = new Set(failed.value)
    if (mismatched.length || missing.length) next.add(path)
    else next.delete(path)
    failed.value = next
  }

  const cancel = (): void => void devpacksApi.cancelVerify()

  function dismiss(): void {
    result.value = null
    target.value = null
  }

  onBeforeUnmount(() => {
    off()
    if (running.value) cancel()
  })

  return { target, running, progress, result, failed, start, cancel, dismiss }
}
