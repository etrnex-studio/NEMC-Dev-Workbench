import { computed, ref, shallowRef } from 'vue'
import type { MailQuery, MailSummary, MailType } from '../../../../../shared/dto/community'
import { useRequest } from '../../../composables/use-request'
import { messagesApi } from '../messages-api'

export const MAIL_TABS = [
  'all',
  'unread',
  'issue_feedback',
  'system_notice',
  'review_notice',
  'important_notice',
  'income_notice'
] as const
export type MailTab = (typeof MAIL_TABS)[number]

/** 首屏 50 条，之后每次滚动到底再取 10 条（与网页端一致）。 */
const FIRST_SPAN = 50
const MORE_SPAN = 10

const isType = (tab: MailTab): tab is MailType => tab !== 'all' && tab !== 'unread'

function mailState() {
  const tab = ref<MailTab>('all')
  const keyword = ref('')
  const grouped = computed(() => tab.value === 'all' && !keyword.value.trim())
  return {
    tab,
    keyword,
    grouped,
    important: shallowRef<MailSummary[]>([]),
    importantTotal: ref(0),
    items: shallowRef<MailSummary[]>([]),
    fetched: ref(0),
    total: ref(0),
    mainLoaded: ref(false),
    loading: ref(false)
  }
}
type MailState = ReturnType<typeof mailState>

function clear(s: MailState): void {
  s.important.value = []
  s.importantTotal.value = 0
  s.items.value = []
  s.fetched.value = 0
  s.total.value = 0
  s.mainLoaded.value = false
}

function mainQuery(s: MailState, start: number, span: number): MailQuery {
  const tab = s.tab.value
  return {
    start,
    span,
    unreadOnly: tab === 'unread',
    type: isType(tab) ? tab : null,
    title: s.keyword.value
  }
}

const importantQuery = (start: number, span: number): MailQuery => ({
  start,
  span,
  unreadOnly: true,
  type: 'important_notice',
  title: ''
})

/** 两段数据的加载；current 不是最新一代时丢弃结果（标签或搜索词已经变化）。 */
function useLoaders(s: MailState, isCurrent: (current: number) => boolean) {
  const { run } = useRequest()

  async function loadImportant(span: number, current: number): Promise<void> {
    const page = await run(() => messagesApi.mails(importantQuery(s.important.value.length, span)))
    if (!page || !isCurrent(current)) return
    s.important.value = [...s.important.value, ...page.items]
    // 取到空页就视为已到末尾，避免总数与实际条数不一致时卡在这一段、不加载“全部消息”
    s.importantTotal.value = page.items.length ? page.total : s.important.value.length
  }

  async function loadMain(span: number, current: number): Promise<void> {
    const page = await run(() => messagesApi.mails(mainQuery(s, s.fetched.value, span)))
    if (!page || !isCurrent(current)) return
    const seen = new Set(s.grouped.value ? s.important.value.map((m) => m.id) : [])
    s.items.value = [...s.items.value, ...page.items.filter((m) => !seen.has(m.id))]
    s.fetched.value += page.items.length
    s.total.value = page.items.length ? page.total : s.fetched.value
    s.mainLoaded.value = true
  }

  async function loadGroupedFirst(span: number, current: number): Promise<void> {
    const [imp, main] = await Promise.all([
      run(() => messagesApi.mails(importantQuery(0, span))),
      run(() => messagesApi.mails(mainQuery(s, 0, span)))
    ])
    if (!isCurrent(current)) return
    if (imp) {
      s.important.value = [...imp.items]
      s.importantTotal.value = imp.items.length ? imp.total : s.important.value.length
    }
    if (main && s.important.value.length >= s.importantTotal.value) {
      const seen = new Set(s.important.value.map((m) => m.id))
      s.items.value = main.items.filter((m) => !seen.has(m.id))
      s.fetched.value = main.items.length
      s.total.value = main.items.length ? main.total : s.fetched.value
      s.mainLoaded.value = true
    }
  }

  return { loadImportant, loadMain, loadGroupedFirst }
}

/**
 * 邮件列表的分组与滚动加载：“全部”标签且没有搜索词时，先列未读重要通知，
 * 再列其余消息并去掉已出现的项（docs/internal/platform/features/feedback-messages.md §5.2）。
 */
export function useMailList() {
  const s = mailState()
  let generation = 0
  const { loadImportant, loadMain, loadGroupedFirst } = useLoaders(
    s,
    (current) => current === generation
  )
  const importantDone = computed(() => s.important.value.length >= s.importantTotal.value)
  const done = computed(
    () =>
      (!s.grouped.value || importantDone.value) &&
      s.mainLoaded.value &&
      s.fetched.value >= s.total.value
  )

  async function guarded(task: (current: number) => Promise<void>): Promise<void> {
    const current = generation
    s.loading.value = true
    try {
      await task(current)
    } finally {
      if (current === generation) s.loading.value = false
    }
  }

  /** 切换标签或搜索词时重新加载；旧请求的结果会被丢弃。 */
  async function reload(): Promise<void> {
    generation += 1
    clear(s)
    await guarded(async (current) => {
      if (s.grouped.value) await loadGroupedFirst(FIRST_SPAN, current)
      else await loadMain(FIRST_SPAN, current)
    })
  }

  async function more(): Promise<void> {
    if (s.loading.value || done.value) return
    await guarded((current) =>
      s.grouped.value && !importantDone.value
        ? loadImportant(MORE_SPAN, current)
        : loadMain(s.mainLoaded.value ? MORE_SPAN : FIRST_SPAN, current)
    )
  }

  /** 打开详情后平台把邮件置为已读，本地同步。 */
  function markLocal(ids: ReadonlySet<string>): void {
    const read = (m: MailSummary) => (ids.has(m.id) ? { ...m, read: true } : m)
    s.important.value = s.important.value.map(read)
    s.items.value = s.items.value.map(read)
  }

  return { ...s, done, reload, more, markLocal }
}
