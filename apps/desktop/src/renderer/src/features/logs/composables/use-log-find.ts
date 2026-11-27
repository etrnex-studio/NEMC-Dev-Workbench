import { computed, ref, watch, type Ref } from 'vue'
import {
  matcherOf,
  rangesIn,
  visibleLines,
  type LogQuery,
  type Matcher,
  type ShownLine,
  type ViewOptions
} from '../log-filter'

/** 查找与过滤：可见的行、命中的行与当前命中；step 前后跳转（循环）。 */
export function useLogFind(lines: Ref<readonly ShownLine[]>) {
  const query = ref<LogQuery>({ text: '', regex: false, caseSensitive: false })
  const options = ref<ViewOptions>({ errorsOnly: false, onlyMatches: false })
  const compiled = computed(() => matcherOf(query.value))
  const matcher = computed<Matcher>(() => (compiled.value === 'invalid' ? null : compiled.value))
  const invalid = computed(() => compiled.value === 'invalid')
  const visible = computed(() => visibleLines(lines.value, matcher.value, options.value))
  const hits = computed(() => {
    const m = matcher.value
    return m ? visible.value.filter((l) => rangesIn(l.text, m).length > 0).map((l) => l.seq) : []
  })
  const index = ref(0)
  watch(hits, (h) => {
    if (index.value >= h.length) index.value = Math.max(0, h.length - 1)
  })
  watch(query, () => void (index.value = 0), { deep: true })
  const currentSeq = computed(() => hits.value[index.value] ?? null)

  /** 前后跳转到命中的行，返回它的序号；没有命中时为 null。 */
  function step(delta: 1 | -1): number | null {
    const n = hits.value.length
    if (n === 0) return null
    index.value = (index.value + delta + n) % n
    return hits.value[index.value] ?? null
  }

  return { query, options, matcher, invalid, visible, hits, index, currentSeq, step }
}
