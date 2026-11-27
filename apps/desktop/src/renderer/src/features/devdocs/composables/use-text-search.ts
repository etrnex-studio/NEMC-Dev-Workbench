/** 全文搜索的结果：随地址中的部分与关键词读取；同一搜索主进程会缓存几分钟，返回结果页时直接显示。 */
import { ref, shallowRef, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { isOk } from '@workbench/shared'
import type { DocsSection, DocTextSearchView } from '../../../../../shared/dto/devdocs'
import { useRequest } from '../../../composables/use-request'
import { devdocsApi } from '../devdocs-api'

export function useTextSearch(section: Ref<DocsSection>, keyword: Ref<string | null>) {
  const { t } = useI18n()
  const { failureText } = useRequest()
  const view = shallowRef<DocTextSearchView | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    const [s, k] = [section.value, keyword.value]
    if (!k || (view.value?.keyword === k && view.value.section === s)) return
    loading.value = true
    error.value = null
    view.value = null
    const result = await devdocsApi.search(k, s)
    if (k !== keyword.value || s !== section.value) return
    loading.value = false
    if (isOk(result)) view.value = result.value
    else error.value = failureText(result) ?? t('errors.unknown')
  }

  watch([section, keyword], () => void load(), { immediate: true })

  function retry(): void {
    view.value = null
    void load()
  }

  return { view, loading, error, retry }
}
