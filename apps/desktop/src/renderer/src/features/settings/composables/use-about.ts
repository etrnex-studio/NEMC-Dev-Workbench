import { onMounted, ref } from 'vue'
import { isOk, type Failure } from '@workbench/shared'
import type { AppInfo, LicenseReport } from '../../../../../shared/dto/app'
import { aboutApi } from '../about-api'

/** “关于”页的数据：应用信息与第三方许可清单。 */
export function useAbout() {
  const info = ref<AppInfo | null>(null)
  const report = ref<LicenseReport | null>(null)
  const failure = ref<Failure | null>(null)
  const loading = ref(true)

  async function load(): Promise<void> {
    loading.value = true
    const [infoResult, reportResult] = await Promise.all([aboutApi.info(), aboutApi.licenses()])
    if (isOk(infoResult)) info.value = infoResult.value
    else failure.value = infoResult
    if (isOk(reportResult)) report.value = reportResult.value
    else failure.value = reportResult
    loading.value = false
  }

  const openLink = (url: string) => aboutApi.openExternal(url)

  onMounted(load)
  return { info, report, failure, loading, openLink }
}
