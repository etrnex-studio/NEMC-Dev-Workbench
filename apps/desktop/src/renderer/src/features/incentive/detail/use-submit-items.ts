import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDialog, useMessage } from 'naive-ui'
import type {
  IncentiveSubmittedItem,
  IncentiveValidItem
} from '../../../../../shared/dto/incentive'
import { useRequest } from '../../../composables/use-request'
import { incentiveApi } from '../incentive-api'

/** 活动模组的报名与取消：已提交的模组不能重复提交；取消报名先确认。 */
export function useSubmitItems(
  activityId: Ref<string>,
  submitted: Ref<readonly IncentiveSubmittedItem[]>,
  onChanged: () => void
) {
  const { t } = useI18n()
  const dialog = useDialog()
  const message = useMessage()
  const { run } = useRequest()
  const reviewing = computed(() => submitted.value.filter((s) => s.status === 'reviewing'))
  const accepted = computed(() => submitted.value.filter((s) => s.status === 'accept'))

  async function add(items: readonly IncentiveValidItem[]): Promise<void> {
    if (items.length === 0) return void message.warning(t('incentive.submit.selectFirst'))
    const ids = items.map((i) => i.itemId)
    const duplicate = [...reviewing.value, ...accepted.value].find((s) => ids.includes(s.itemId))
    if (duplicate) {
      return void message.error(t('incentive.submit.duplicate', { name: duplicate.itemName }))
    }
    const request = { id: activityId.value, action: 'add' as const, itemIds: ids }
    const done = await run(() => incentiveApi.submitItems(request), t('incentive.submit.added'))
    if (done !== undefined) onChanged()
  }

  function remove(ids: readonly string[]): void {
    if (ids.length === 0) return void message.warning(t('incentive.submit.selectFirst'))
    dialog.warning({
      title: t('incentive.submit.removeTitle'),
      content: t('incentive.submit.removeContent', { n: ids.length }),
      positiveText: t('incentive.submit.confirm'),
      negativeText: t('incentive.useCoupon.cancel'),
      onPositiveClick: async () => {
        const request = { id: activityId.value, action: 'remove' as const, itemIds: [...ids] }
        const done = await run(
          () => incentiveApi.submitItems(request),
          t('incentive.submit.removed')
        )
        if (done !== undefined) onChanged()
      }
    })
  }

  return { reviewing, accepted, add, remove }
}
