import { computed, ref, watch, type Ref } from 'vue'
import { isOk } from '@workbench/shared'
import type { PromotionApplicationView, PromotionSlot } from '../../../../../shared/dto/marketing'
import { promotionApi } from './promotion-api'
import { fromRow, isPush, type ApplicationTarget, type Form } from './use-application-form'

type ImageSpec = PromotionSlot['image']

const sameSize = (a: ImageSpec | undefined, b: ImageSpec): boolean =>
  Boolean(a && b && a.width === b.width && a.height === b.height)

/**
 * 用往期申请填表：作品与分类只在当前推广位支持该分类时带入；
 * 图片只在两次推广位的图片尺寸相同时沿用，否则保留当前已上传的图片。
 */
export function templateForm(
  row: PromotionApplicationView,
  current: { slot: PromotionSlot; form: Form; slots: readonly PromotionSlot[] }
): Form {
  const patch = fromRow(row)
  const { slot, form } = current
  const category = slot.categories.find((c) => c === patch.category) ?? null
  const source = current.slots.find((s) => s.key === row.slot)?.image
  const sameImage = sameSize(source, slot.image) && Boolean(patch.imageUrl)
  return {
    ...patch,
    category: category ?? form.category,
    itemId: category ? patch.itemId : form.itemId,
    itemName: category ? patch.itemName : form.itemName,
    imageUrl: sameImage ? patch.imageUrl : form.imageUrl,
    imageName: sameImage ? '' : form.imageName,
    bid: form.bid
  }
}

/** 推广申请（不含竞拍、不含修改已有申请）打开时读取往期模板，只保留与当前推广位内容类型一致的记录。 */
export function useTemplates(target: Ref<ApplicationTarget | null>) {
  const rows = ref<PromotionApplicationView[]>([])
  const loading = ref(false)

  watch(target, async (value) => {
    rows.value = []
    if (!value || value.mode !== 'apply' || value.editing) {
      loading.value = false
      return
    }
    loading.value = true
    const result = await promotionApi.templates(value.platform)
    if (target.value !== value) return
    loading.value = false
    if (isOk(result)) rows.value = result.value
  })

  const usable = computed(() => {
    const push = isPush(target.value?.slot)
    return rows.value.filter((r) =>
      push
        ? Boolean(r.pushTitle || r.pushContent)
        : Boolean(r.activityHtml || r.featureHtml || r.updateHtml)
    )
  })
  const enabled = computed(() => target.value?.mode === 'apply' && !target.value.editing)

  return { usable, loading, enabled }
}
