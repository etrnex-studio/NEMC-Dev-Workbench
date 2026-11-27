import { computed, onMounted } from 'vue'
import { useRequest } from '../../../composables/use-request'
import { useSettingsStore } from '../../../stores/settings.store'
import { useUpdaterStore } from '../../../stores/updater.store'

/** 软件更新卡片：状态取自全局的 updater store；自动检查的开关保存在应用设置里。 */
export function useUpdates() {
  const store = useUpdaterStore()
  const settings = useSettingsStore()
  const { run, failureText } = useRequest()

  const status = computed(() => store.status)
  const autoCheck = computed(() => settings.settings?.updates.autoCheck ?? true)
  /** 失败也是一种状态：按失败码显示说明，不弹提示。 */
  const errorText = computed(() => {
    const s = status.value
    return s?.state === 'error' ? failureText({ message: '', code: s.code }) : null
  })

  onMounted(() => void store.load())

  return {
    status,
    autoCheck,
    errorText,
    check: () => void run(store.check),
    download: () => void run(store.download),
    install: () => void run(store.install),
    setAutoCheck: (value: boolean) => settings.update({ updates: { autoCheck: value } })
  }
}
