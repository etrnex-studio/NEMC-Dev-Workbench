import { isOk } from '@workbench/shared'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Result } from '@workbench/shared'
import type { DevPacksOverview, DevPackVersion } from '../../../../../shared/dto/devpacks'
import { useDevPacksStore } from '../../../stores/devpacks.store'
import { devpacksApi } from '../devpacks-api'
import { useRequest } from '../../../composables/use-request'

/** 开发包概览与目录、默认版本操作；结果写回 store，侧栏提示随之更新。 */
export function useDevPacks() {
  const store = useDevPacksStore()
  const { run: call } = useRequest()
  const { t } = useI18n()
  const loading = ref(false)
  const launching = ref<string | null>(null)
  /** 各版本目录的占用空间；每次扫描后重新请求，统计完成前为空。 */
  const sizes = ref<Readonly<Record<string, number>>>({})

  watch(
    () => store.overview,
    async (overview) => {
      if (!overview?.versions.length) return
      const result = await devpacksApi.sizes()
      if (isOk(result)) sizes.value = result.value
    },
    { immediate: true }
  )

  async function apply(fn: () => Promise<Result<DevPacksOverview>>, success?: string) {
    loading.value = true
    try {
      const next = await call(fn, success)
      if (next) store.set(next)
    } finally {
      loading.value = false
    }
  }

  return {
    overview: computed(() => store.overview),
    loading,
    sizeOf: (path: string): number | null => sizes.value[path] ?? null,
    rescan: () => apply(store.refresh),
    addDir: () => apply(devpacksApi.addDir),
    removeDir: (path: string) =>
      apply(() => devpacksApi.removeDir(path), t('devpacks.messages.dirRemoved')),
    setDefault: ({ version, path }: DevPackVersion) =>
      apply(
        () => devpacksApi.setDefault({ version, path }),
        t('devpacks.messages.defaultSet', { version })
      ),
    resetDefault: () =>
      apply(() => devpacksApi.setDefault(null), t('devpacks.messages.defaultReset')),
    openFolder: ({ path }: DevPackVersion) => void call(() => devpacksApi.openFolder(path)),
    openStudio: () => void call(devpacksApi.openStudio, t('devpacks.messages.studioOpened')),
    saveLaunchArgs: (args: string) =>
      apply(() => devpacksApi.setLaunchArgs(args), t('devpacks.messages.argsSaved')),
    launching,
    async launch({ path, version }: DevPackVersion) {
      launching.value = path
      try {
        await call(() => devpacksApi.launch(path), t('devpacks.messages.launched', { version }))
      } finally {
        launching.value = null
      }
    }
  }
}
