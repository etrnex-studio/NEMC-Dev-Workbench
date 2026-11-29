import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { McdkOptions, McdkPathTarget } from '../../../../../shared/dto/mcdk'
import { useRequest } from '../../../composables/use-request'
import { toolsApi } from '../tools-api'

/** MCDK 设置：修改即保存，按顺序提交；保存失败时恢复为主进程保存过的值，并同步外部（如 MCP）改动。 */
export function useMcdkOptions() {
  const { run } = useRequest()
  const { t } = useI18n()
  const options = ref<McdkOptions | null>(null)
  const choosing = ref<McdkPathTarget | null>(null)
  let queue: Promise<void> = Promise.resolve()
  let pending = 0

  const stop = toolsApi.onMcdkOptionsChanged((next) => {
    if (pending === 0) options.value = next
  })
  onBeforeUnmount(stop)

  async function submit(next: McdkOptions): Promise<void> {
    try {
      const saved = await run(() => toolsApi.mcdkOptionsUpdate(next))
      if (saved === undefined) options.value = (await run(toolsApi.mcdkOptions)) ?? options.value
      else if (options.value === next) options.value = saved
    } finally {
      pending = Math.max(0, pending - 1)
    }
  }

  function set(change: (o: McdkOptions) => McdkOptions): void {
    if (!options.value) return
    const next = change(options.value)
    options.value = next
    pending += 1
    queue = queue.then(() => submit(next))
  }

  async function choose(target: McdkPathTarget): Promise<void> {
    choosing.value = target
    try {
      options.value = (await run(() => toolsApi.mcdkOptionsChoose(target))) ?? options.value
    } finally {
      choosing.value = null
    }
  }

  return {
    options,
    choosing,
    load: async () => void (options.value = (await run(toolsApi.mcdkOptions)) ?? null),
    set,
    choose,
    reset: async () => {
      options.value =
        (await run(toolsApi.mcdkOptionsReset, t('settings.mcdkOptions.resetDone'))) ?? options.value
    }
  }
}
