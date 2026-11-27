import { computed, ref, watch, type Ref } from 'vue'
import type {
  PromotionMode,
  PromotionOverview,
  PromotionPlatform,
  PromotionSlot
} from '../../../../../shared/dto/marketing'

/** 我的申请页签；其余页签的值是位置的 key。 */
export const MY_APPLY = 'myApply'

/** 当前位置的保证金。 */
function usePositionInfo(
  overview: Ref<PromotionOverview | null>,
  current: { slot: Ref<PromotionSlot | undefined>; mode: Ref<PromotionMode> }
) {
  const { slot, mode } = current
  const position = (id: string | undefined) => overview.value?.positions.find((p) => p.id === id)
  const requiredDeposit = computed(() => position(slot.value?.auctionPositionId)?.deposit ?? 0)
  const depositShort = computed(
    () => mode.value === 'auction' && (overview.value?.deposit.amount ?? 0) < requiredDeposit.value
  )

  return { requiredDeposit, depositShort, position }
}

/**
 * 推广位页面的页签与模式，规则与网页端一致：
 * 竞拍只在电脑版、且开关打开并且没有竞拍限制时出现（发烧平台没有竞拍）；有申请限制时不显示申请。
 */
export function usePromotionView(
  overview: Ref<PromotionOverview | null>,
  platform: Ref<PromotionPlatform>
) {
  const view = ref<string>(MY_APPLY)
  const mode = ref<PromotionMode>('apply')

  const slots = computed<PromotionSlot[]>(() => {
    const o = overview.value
    if (!o) return []
    const now = Date.now()
    const visible: Partial<Record<PromotionSlot['key'], boolean>> = {
      popupWindow: o.popupOpensAt !== null && now >= o.popupOpensAt,
      componentCenter: o.switches.pcComponent,
      hotItem: o.switches.pcHotItem
    }
    return o.slots.filter(
      (s) => s.platform === platform.value && !s.revisionOnly && visible[s.key] !== false
    )
  })
  const slot = computed(() => slots.value.find((s) => s.key === view.value))

  const applyAllowed = computed(() => {
    const limits = overview.value?.switches.limits
    return !(platform.value === 'pc' ? limits?.pcApply : limits?.peApply)
  })
  const auctionAllowed = computed(() => {
    const s = overview.value?.switches
    return platform.value === 'pc' && Boolean(s?.pcAuction) && !s?.limits.pcAuction
  })
  const modes = computed<PromotionMode[]>(() => {
    const auction =
      auctionAllowed.value && (view.value === MY_APPLY || Boolean(slot.value?.auctionPositionId))
    return [
      ...(applyAllowed.value ? (['apply'] as const) : []),
      ...(auction ? (['auction'] as const) : [])
    ]
  })

  const info = usePositionInfo(overview, { slot, mode })

  watch([view, modes], () => {
    if (!modes.value.includes(mode.value)) mode.value = modes.value[0] ?? 'apply'
  })

  function open(key: string, nextMode: PromotionMode): void {
    view.value = key
    mode.value = nextMode
  }

  /** 首次加载后默认打开第一个位置。 */
  function init(): void {
    view.value = slots.value[0]?.key ?? MY_APPLY
  }

  return { view, mode, slots, slot, modes, ...info, open, init }
}
