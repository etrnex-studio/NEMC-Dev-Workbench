import { ref, shallowRef, watch, type Ref } from 'vue'
import { isOk } from '@workbench/shared'
import type { PerfDataset, PerfResultView } from '../../../../../shared/dto/logs'
import { useRequest } from '../../../composables/use-request'
import { logsApi } from '../logs-api'

/** 项目里保存的性能分析结果：列出各次采集，选中一次时读取它的完整数据集。 */
export function usePerfResults(sourceId: Ref<string | null>) {
  const { failureText } = useRequest()
  const results = ref<PerfResultView[]>([])
  const jobId = ref<string | null>(null)
  const dataset = shallowRef<PerfDataset | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  let token = 0

  /** 重新列出；select 为刚完成的采集，否则保留当前选择或取最新的一次。 */
  async function refresh(select?: string): Promise<void> {
    const id = sourceId.value
    const listed = id ? await logsApi.perfResults(id) : null
    results.value = listed && isOk(listed) ? [...listed.value] : []
    const keep = results.value.some((r) => r.jobId === jobId.value)
    jobId.value = select ?? (keep ? jobId.value : (results.value[0]?.jobId ?? null))
  }

  async function load(): Promise<void> {
    const mine = (token += 1)
    dataset.value = null
    error.value = null
    if (!sourceId.value || !jobId.value) return
    loading.value = true
    const read = await logsApi.perfDataset(sourceId.value, jobId.value)
    if (mine !== token) return
    loading.value = false
    if (isOk(read)) dataset.value = read.value
    else error.value = failureText(read)
  }

  async function openTracy(): Promise<void> {
    if (!sourceId.value || !jobId.value) return
    const opened = await logsApi.openTracy(sourceId.value, jobId.value)
    error.value = isOk(opened) ? null : failureText(opened)
  }

  watch(jobId, () => void load())
  watch(sourceId, () => void refresh())
  return { results, jobId, dataset, loading, error, refresh, openTracy }
}
