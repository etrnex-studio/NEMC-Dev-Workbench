import { computed, ref, shallowRef, type ShallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDialog } from 'naive-ui'
import type { Result } from '@workbench/shared'
import type {
  MailCounts,
  MailDetailView,
  MailSummary,
  MailType
} from '../../../../../shared/dto/community'
import { useRequest } from '../../../composables/use-request'
import { useBadgesStore } from '../../../stores/badges.store'
import { messagesApi } from '../messages-api'
import { useMailList, type MailTab } from './use-mail-list'

function decrement(counts: MailCounts, type: MailSummary['type']): MailCounts {
  const byType = { ...counts.byType }
  if (type !== 'other') {
    const current = byType[type]
    byType[type] = { ...current, unread: Math.max(0, current.unread - 1) }
  }
  return { ...counts, unread: Math.max(0, counts.unread - 1), byType }
}

function tabTotal(tab: MailTab, c: MailCounts): number {
  if (tab === 'all') return c.total
  return tab === 'unread' ? c.unread : c.byType[tab].total
}

/** 打开详情：平台在此时置为已读，本地同步列表与未读数。 */
function useMailDetail(
  list: ReturnType<typeof useMailList>,
  counts: ShallowRef<MailCounts | null>
) {
  const { run } = useRequest()
  const badges = useBadgesStore()
  const active = shallowRef<MailSummary | null>(null)
  const detail = shallowRef<MailDetailView | null>(null)
  const loading = ref(false)

  async function open(mail: MailSummary): Promise<void> {
    active.value = mail
    detail.value = null
    loading.value = true
    const view = await run(() => messagesApi.detail(mail.id))
    if (active.value?.id !== mail.id) return
    loading.value = false
    if (!view) return
    detail.value = view
    if (mail.read) return
    list.markLocal(new Set([mail.id]))
    active.value = { ...mail, read: true }
    if (counts.value) counts.value = decrement(counts.value, mail.type)
    void badges.refresh()
  }

  function close(): void {
    active.value = null
    detail.value = null
  }

  return { active, detail, loading, open, close }
}

/** 三种写操作都先确认，成功后整体刷新。 */
function useMailActions(selected: { value: string[] }, reset: () => Promise<void>) {
  const { t } = useI18n()
  const dialog = useDialog()
  const { run } = useRequest()
  const badges = useBadgesStore()

  function confirmThen(content: string, action: () => Promise<Result<null>>, done: string): void {
    dialog.warning({
      title: t('community.mail.confirmTitle'),
      content,
      positiveText: t('community.common.confirm'),
      negativeText: t('common.cancel'),
      onPositiveClick: async () => {
        if ((await run(action, done)) === undefined) return
        await reset()
        // 已读与删除会改变侧栏的未读数
        void badges.refresh()
      }
    })
  }

  function markRead(): void {
    const ids = [...selected.value]
    const content = ids.length
      ? t('community.mail.markSelectedConfirm', { n: ids.length })
      : t('community.mail.markAllConfirm')
    confirmThen(content, () => messagesApi.markRead(ids), t('community.mail.marked'))
  }

  function deleteRead(): void {
    const ids = [...new Set(selected.value)]
    const content = t('community.mail.deleteReadConfirm', { n: ids.length })
    confirmThen(content, () => messagesApi.remove(ids), t('community.mail.deleted'))
  }

  /** 详情里的删除只删当前一条，与网页端一样不检查是否已读。 */
  function deleteOne(id: string): void {
    const content = t('community.mail.deleteCurrentConfirm')
    confirmThen(content, () => messagesApi.remove([id]), t('community.mail.deleted'))
  }

  return { markRead, deleteRead, deleteOne }
}

/** 系统消息页的状态：列表、计数、多选、详情与写操作（docs/internal/platform/features/feedback-messages.md §5.2）。 */
export function useMailbox() {
  const { run } = useRequest()
  const list = useMailList()
  const counts = shallowRef<MailCounts | null>(null)
  const selected = ref<string[]>([])
  const detail = useMailDetail(list, counts)

  const loaded = computed(() => [...list.important.value, ...list.items.value])
  const allChecked = computed(
    () => loaded.value.length > 0 && selected.value.length === loaded.value.length
  )
  const canDeleteRead = computed(
    () =>
      selected.value.length > 0 &&
      selected.value.every((id) => loaded.value.find((m) => m.id === id)?.read)
  )
  const shownTotal = computed(() => {
    const c = counts.value
    return list.keyword.value.trim() || !c ? list.total.value : tabTotal(list.tab.value, c)
  })

  /** 标签角标：除“全部”外按对应未读数。 */
  function badge(tab: MailTab): number {
    const c = counts.value
    if (!c || tab === 'all') return 0
    return tab === 'unread' ? c.unread : c.byType[tab as MailType].unread
  }

  // 计数与列表一起重新读取；更早发出的计数请求（例如切换账号前的）回来时丢弃
  let generation = 0
  async function reset(): Promise<void> {
    const current = ++generation
    selected.value = []
    counts.value = null
    detail.close()
    const [, value] = await Promise.all([list.reload(), run(() => messagesApi.counts())])
    if (value && current === generation) counts.value = value
  }

  const actions = useMailActions(selected, reset)
  const toggleAll = (checked: boolean) =>
    void (selected.value = checked ? loaded.value.map((m) => m.id) : [])
  const deleteCurrent = () => detail.active.value && actions.deleteOne(detail.active.value.id)

  return {
    list,
    counts,
    selected,
    active: detail.active,
    detail: detail.detail,
    detailLoading: detail.loading,
    allChecked,
    canDeleteRead,
    shownTotal,
    badge,
    reset,
    open: detail.open,
    toggleAll,
    markRead: actions.markRead,
    deleteRead: actions.deleteRead,
    deleteCurrent
  }
}
