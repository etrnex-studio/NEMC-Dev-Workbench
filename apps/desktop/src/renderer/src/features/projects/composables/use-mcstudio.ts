import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { isOk } from '@workbench/shared'
import type {
  ImportProgress,
  ImportSummary,
  McStudioScanView,
  McStudioWorkView
} from '../../../../../shared/dto/projects'
import { useRequest } from '../../../composables/use-request'
import { projectsApi } from '../projects-api'
import { canImport, statusOf, type RowStatus } from './mcstudio-works'

/** 扫描官方工作站的下载目录：自动检测失败时不弹错误，由页面说明如何手动选择。 */
export function useMcStudioScan() {
  const { run, failureText } = useRequest()
  const scan = shallowRef<McStudioScanView | null>(null)
  const scanning = ref(false)
  const missingReason = ref<string | null>(null)

  async function guarded(task: () => Promise<void>): Promise<void> {
    scanning.value = true
    try {
      await task()
    } finally {
      scanning.value = false
    }
  }

  const detect = () =>
    guarded(async () => {
      const result = await projectsApi.mcstudioScan(false)
      scan.value = isOk(result) ? result.value : null
      missingReason.value = isOk(result) ? null : (failureText(result) ?? '')
    })

  const choose = () =>
    guarded(async () => {
      const value = await run(() => projectsApi.mcstudioScan(true))
      if (!value) return
      scan.value = value
      missingReason.value = null
    })

  return { scan, scanning, missingReason, detect, choose }
}

/** 选择并导入作品：订阅主进程的逐项进度，离开页面时取消订阅。 */
export function useMcStudioImport(works: () => readonly McStudioWorkView[]) {
  const { run, failureText } = useRequest()
  const describe = (p: ImportProgress): string => failureText(p) ?? ''
  const selected = shallowRef<ReadonlySet<string>>(new Set())
  const pending = shallowRef<ReadonlySet<string>>(new Set())
  const progress = shallowRef<Readonly<Record<string, ImportProgress>>>({})
  const summary = shallowRef<ImportSummary | null>(null)
  const importing = ref(false)
  const initGit = ref(true)

  const importable = computed(() =>
    works()
      .filter((w) => canImport(w) && progress.value[w.key]?.state !== 'done')
      .map((w) => w.key)
  )
  const allSelected = computed(
    () => importable.value.length > 0 && importable.value.every((k) => selected.value.has(k))
  )
  const status = computed(() => {
    const map: Record<string, RowStatus | null> = {}
    for (const w of works())
      map[w.key] = statusOf(progress.value[w.key], pending.value.has(w.key), describe)
    return map
  })

  function toggle(key: string, on: boolean): void {
    const next = new Set(selected.value)
    if (on) next.add(key)
    else next.delete(key)
    selected.value = next
  }

  const toggleAll = (on: boolean): void =>
    void (selected.value = new Set(on ? importable.value : []))

  onBeforeUnmount(
    projectsApi.onImportProgress((p) => (progress.value = { ...progress.value, [p.key]: p }))
  )

  async function start(): Promise<void> {
    const keys = [...selected.value]
    if (keys.length === 0) return
    importing.value = true
    pending.value = new Set(keys)
    progress.value = Object.fromEntries(
      Object.entries(progress.value).filter(([key]) => !pending.value.has(key))
    )
    summary.value = null
    try {
      const result = await run(() => projectsApi.mcstudioImport(keys, initGit.value))
      if (result) summary.value = result
      selected.value = new Set()
    } finally {
      pending.value = new Set()
      importing.value = false
    }
  }

  return { selected, status, summary, importing, initGit, allSelected, toggle, toggleAll, start }
}
