<script setup lang="ts">
/** 列表页的全部弹窗；打开状态与流程来自 useListingActions。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { ListingContextView } from '../../../../../shared/dto/listing'
import { useRequest } from '../../../composables/use-request'
import { formatDateTimeSec } from '../../../lib/date-format'
import ApplyReviewDialog from '../dialogs/ApplyReviewDialog.vue'
import ReasonDialog from '../dialogs/ReasonDialog.vue'
import ScheduleOnlineDialog from '../dialogs/ScheduleOnlineDialog.vue'
import { listingApi } from '../listing-api'
import { submitReview } from './review-flows'
import { payDeposit, submitOnline } from './sale-flows'
import type { ListingActions } from './use-listing-actions'
import ConflictNotifyFields from '../dialogs/ConflictNotifyFields.vue'
import DepositDialog from '../dialogs/DepositDialog.vue'
import FeedbackDialog from '../dialogs/FeedbackDialog.vue'
import LobbyConfigDialog from '../dialogs/LobbyConfigDialog.vue'
import MemoryWarning from '../dialogs/MemoryWarning.vue'
import PerfExemptDialog from '../dialogs/PerfExemptDialog.vue'
import PerfServiceDialog from '../dialogs/PerfServiceDialog.vue'
import PlayPlanDialog from '../dialogs/PlayPlanDialog.vue'
import PriceAdjustDialog from '../dialogs/PriceAdjustDialog.vue'
import StorageSortDialog from '../dialogs/StorageSortDialog.vue'
import TextDialog from '../dialogs/TextDialog.vue'

// 加急与免审弱下架原因的长度上限
const REASON_MAX = 2000

const props = defineProps<{ actions: ListingActions; context: ListingContextView }>()
const { t } = useI18n()
const message = useMessage()
const { run } = useRequest()
const { dialogs, env } = props.actions
const conflictMode = ref<0 | 1 | 2>(0)
const conflictScopes = ref<number[]>([0])

watch(
  () => dialogs.review,
  () => {
    conflictMode.value = 0
    conflictScopes.value = [0]
  }
)

function confirmReview(text: string): void {
  const row = dialogs.review
  if (!row) return
  const withConflict = row.type === 2 && props.context.account.canSetConflictNotify
  if (withConflict && conflictMode.value !== 0 && conflictScopes.value.length === 0)
    return void message.warning(t('listing.flows.scopeRequired'))
  const conflict =
    withConflict && conflictMode.value !== 0
      ? { mode: conflictMode.value, scopes: conflictScopes.value }
      : null
  void submitReview(env, row, { text, conflict })
}

async function openAgreement(): Promise<void> {
  const agreement = await run(() => listingApi.agreement())
  if (!agreement) return
  dialogs.text = {
    title: t('listing.dialogs.playPlan.agreementTitle'),
    body: agreement.text,
    footnote: agreement.updatedAt
      ? t('listing.dialogs.playPlan.updatedAt', { time: formatDateTimeSec(agreement.updatedAt) })
      : undefined
  }
}

function closeStorage(): void {
  dialogs.storage = null
  env.refresh()
}

/** 弹窗内的写操作完成后关闭弹窗并刷新列表（性能评测服务还会消耗额度，一并刷新上下文）。 */
function finish(key: 'price' | 'perfExempt' | 'perfService' | 'lobby'): void {
  dialogs[key] = null
  env.refresh()
  if (key === 'perfService') env.refreshContext()
}
</script>

<template>
  <ApplyReviewDialog
    :name="dialogs.review?.name ?? null"
    :busy="dialogs.busy"
    @close="dialogs.review = null"
    @confirm="confirmReview"
  >
    <ConflictNotifyFields
      v-if="dialogs.review?.type === 2 && context.account.canSetConflictNotify"
      v-model:mode="conflictMode"
      v-model:scopes="conflictScopes"
    />
  </ApplyReviewDialog>
  <ScheduleOnlineDialog
    :name="dialogs.schedule?.name ?? null"
    :busy="dialogs.busy"
    @close="dialogs.schedule = null"
    @confirm="(at: number | null) => dialogs.schedule && submitOnline(env, dialogs.schedule, at)"
  >
    <MemoryWarning v-if="dialogs.schedule?.memoryWarning" :size="dialogs.schedule.memorySize" />
  </ScheduleOnlineDialog>
  <DepositDialog
    :state="dialogs.deposit"
    :busy="dialogs.busy"
    @close="dialogs.deposit = null"
    @pay="(state) => payDeposit(env, state)"
  />
  <FeedbackDialog :row="dialogs.feedback" @close="dialogs.feedback = null" />
  <PriceAdjustDialog :row="dialogs.price" @close="dialogs.price = null" @done="finish('price')" />
  <ReasonDialog
    :show="dialogs.reason !== null"
    :title="dialogs.reason?.title ?? ''"
    :message="dialogs.reason?.message"
    :placeholder="dialogs.reason?.placeholder"
    :required="dialogs.reason?.required ?? ''"
    :maxlength="REASON_MAX"
    @close="dialogs.reason?.resolve(null)"
    @submit="(reason: string) => dialogs.reason?.resolve(reason)"
  />
  <PerfExemptDialog
    :row="dialogs.perfExempt"
    @close="dialogs.perfExempt = null"
    @done="finish('perfExempt')"
  />
  <PerfServiceDialog
    :row="dialogs.perfService"
    :monthly="context.texts.perfServiceMonthly"
    :remain="context.account.perfServiceRemain"
    @close="dialogs.perfService = null"
    @done="finish('perfService')"
  />
  <LobbyConfigDialog :row="dialogs.lobby" @close="dialogs.lobby = null" @done="finish('lobby')" />
  <StorageSortDialog :row="dialogs.storage" @close="closeStorage" />
  <PlayPlanDialog
    :show="dialogs.playPlan"
    :type-names="context.typeNames"
    @close="dialogs.playPlan = false"
    @done="env.refresh()"
    @agreement="openAgreement"
  />
  <TextDialog :text="dialogs.text" @close="dialogs.text = null" />
</template>
