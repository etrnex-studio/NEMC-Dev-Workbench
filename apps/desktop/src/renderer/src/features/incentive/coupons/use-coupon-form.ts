import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CouponCandidate } from '../../../../../shared/dto/incentive'
import { useRequest } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { incentiveApi } from '../incentive-api'
import { PERIOD_TAIL } from './coupon-rules'

// 与网页端一致：输入停顿 300 毫秒后搜索；输入为空时清空结果
const SEARCH_DELAY = 300

/** 可推广作品的远程搜索；不能推广的作品显示原因并置灰。 */
function useCandidateSearch() {
  const { t } = useI18n()
  const { run } = useRequest()
  const candidates = ref<CouponCandidate[]>([])
  const searching = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  const options = computed(() =>
    candidates.value.map((c) => ({
      value: c.itemId,
      disabled: Boolean(c.rejectReason),
      label: c.rejectReason
        ? t('incentive.useCoupon.rejectReason', { name: c.itemName, reason: c.rejectReason })
        : c.itemName
    }))
  )

  function search(keyword: string): void {
    clearTimeout(timer)
    const word = keyword.trim()
    if (!word) return void (candidates.value = [])
    timer = setTimeout(async () => {
      searching.value = true
      candidates.value = (await run(() => incentiveApi.candidates(word))) ?? []
      searching.value = false
    }, SEARCH_DELAY)
  }

  function clear(): void {
    clearTimeout(timer)
    candidates.value = []
  }

  const nameOf = (id: string | null): string =>
    candidates.value.find((c) => c.itemId === id)?.itemName ?? ''

  return { options, searching, search, clear, nameOf }
}

/** 使用推广券的表单：开始日、推广作品、所选推广券；提交前逐项校验。 */
export function useCouponForm() {
  const { t } = useI18n()
  const startAt = ref<number | null>(null)
  const itemId = ref<string | null>(null)
  const couponIds = ref<string[]>([])
  const touched = ref(false)
  const candidates = useCandidateSearch()

  const range = computed(() =>
    startAt.value === null
      ? null
      : { from: formatDate(startAt.value), to: formatDate(startAt.value + PERIOD_TAIL) }
  )
  const errors = computed(() => ({
    start: touched.value && startAt.value === null ? t('incentive.useCoupon.needStart') : '',
    item: touched.value && !itemId.value ? t('incentive.useCoupon.needItem') : '',
    coupons:
      touched.value && couponIds.value.length === 0 ? t('incentive.useCoupon.needCoupons') : ''
  }))

  function reset(): void {
    candidates.clear()
    startAt.value = null
    itemId.value = null
    couponIds.value = []
    touched.value = false
  }

  /** 校验通过时返回请求体与作品名称，否则显示各项提示并返回 null。 */
  function validate() {
    touched.value = true
    if (startAt.value === null || !itemId.value || couponIds.value.length === 0) return null
    return {
      request: { startAt: startAt.value, itemId: itemId.value, couponIds: [...couponIds.value] },
      itemName: candidates.nameOf(itemId.value)
    }
  }

  return { startAt, itemId, couponIds, range, errors, candidates, reset, validate }
}
