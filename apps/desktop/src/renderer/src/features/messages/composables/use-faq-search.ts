import { computed, ref, watch, type Ref } from 'vue'
import type { FaqCategoryView, FaqQuestionView } from '../../../../../shared/dto/community'

const plain = (q: FaqQuestionView): string =>
  [q.title, ...q.body.map((p) => p.map((s) => s.text).join(''))].join('\n').toLowerCase()

/** 常见问题的选中、展开与关键词搜索：结果按问题计数，上下键或回车在结果间跳转。 */
export function useFaqSearch(categories: Ref<readonly FaqCategoryView[]>) {
  const keyword = ref('')
  const selectedId = ref<string | null>(null)
  const expanded = ref<string[]>([])
  const cursor = ref(0)

  const flat = computed(() =>
    categories.value.flatMap((c) => c.questions.map((q) => ({ category: c.id, question: q })))
  )
  const matches = computed(() => {
    const key = keyword.value.trim().toLowerCase()
    return key ? flat.value.filter((e) => plain(e.question).includes(key)) : []
  })
  const selected = computed(
    () => flat.value.find((e) => e.question.id === selectedId.value)?.question ?? null
  )

  function select(categoryId: string, questionId: string): void {
    selectedId.value = questionId
    if (!expanded.value.includes(categoryId)) expanded.value = [...expanded.value, categoryId]
  }

  function jump(delta: number): void {
    const total = matches.value.length
    if (!total) return
    cursor.value = (cursor.value + delta + total) % total
    const hit = matches.value[cursor.value]
    if (hit) select(hit.category, hit.question.id)
  }

  // 新的搜索词从第一个结果开始
  watch(matches, (list) => {
    cursor.value = 0
    const first = list[0]
    if (first) select(first.category, first.question.id)
  })

  return { keyword, selected, selectedId, expanded, matches, cursor, select, jump }
}
