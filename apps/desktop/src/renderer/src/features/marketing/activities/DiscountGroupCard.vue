<script setup lang="ts">
/** 折扣特卖的一个报名分组：活动标准、可参与资源、审核中与已参与的资源。 */
import { computed, h, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NCard,
  NDataTable,
  NTag,
  useDialog,
  useMessage,
  type DataTableColumns
} from 'naive-ui'
import type {
  ActivityCandidate,
  DiscountActivityView,
  DiscountJoinedItem
} from '../../../../../shared/dto/marketing'
import { useLoader, useRequest } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { activitiesApi, discounted } from './activities-api'
import { tableScrollX } from '../../../components/base/table-width'

type Group = DiscountActivityView['groups'][number]
const props = defineProps<{
  activity: DiscountActivityView
  group: Group
  itemTypes: Readonly<Record<number, string>>
  closed: boolean
}>()
const emit = defineEmits<{ join: [items: ActivityCandidate[]] }>()
const { t } = useI18n()
const dialog = useDialog()
const message = useMessage()
const { run } = useRequest()
const LIMIT = 10
const data = useLoader(() => activitiesApi.discountGroup(props.activity.id, props.group.moduleId))
const selected = ref<string[]>([])

const reviewing = computed(() =>
  (data.data.value?.joined ?? []).filter((i) => i.status === 'reviewing')
)
const accepted = computed(() =>
  (data.data.value?.joined ?? []).filter((i) => i.status === 'accept')
)
/** 活动标准：顺序与措辞同网页端，满减特卖多出满减与调价限制两条。 */
const standards = computed(() => {
  const g = props.group
  const types = g.itemTypes.map((c) => props.itemTypes[c] ?? String(c)).join('、')
  const range = t('marketing.discount.std.range', { min: g.minDiscount, max: g.maxDiscount })
  const firstOnline =
    g.firstOnlineFrom !== null
      ? [
          t('marketing.discount.std.firstOnline', {
            from: formatDate(g.firstOnlineFrom),
            to: formatDate(g.firstOnlineTo)
          })
        ]
      : []
  const rebate = g.rebate
    ? [
        t('marketing.discount.std.rebate', g.rebate),
        range,
        t('marketing.discount.std.priceLock', { days: g.priceLockDays ?? 0 })
      ]
    : [range]
  const rules = [
    t('marketing.discount.std.types', { types: types || '-' }),
    ...rebate,
    t('marketing.discount.std.minPrice', { price: g.minPrice }),
    ...firstOnline
  ]
  return rules.map((text, n) => `${n + 1}.${text}`)
})

function join(items: ActivityCandidate[]): void {
  if (!items.length) return
  if (reviewing.value.length + accepted.value.length + items.length > LIMIT)
    return void message.warning(t('marketing.discount.limit', { limit: LIMIT }))
  if (!items.some((i) => i.inAdPlan)) return emit('join', items)
  dialog.warning({
    title: t('marketing.discount.adPlanTitle'),
    content: t('marketing.discount.adPlan'),
    positiveText: t('marketing.common.continue'),
    negativeText: t('common.cancel'),
    onPositiveClick: () => emit('join', items)
  })
}

function cancel(item: DiscountJoinedItem): void {
  dialog.warning({
    title: t('marketing.discount.cancel'),
    content: t('marketing.discount.cancelConfirm', { name: item.itemName }),
    positiveText: t('marketing.discount.cancel'),
    negativeText: t('common.cancel'),
    onPositiveClick: async () =>
      void (
        (await run(
          () => activitiesApi.cancelDiscount(props.activity.id, item.itemId),
          t('marketing.discount.cancelled')
        )) !== undefined && data.load()
      )
  })
}

const nameCell = (i: ActivityCandidate) => [
  i.itemName,
  i.inAdPlan
    ? h(NTag, { size: 'tiny', bordered: false, type: 'warning', class: 'gap' }, () =>
        t('marketing.discount.adTag')
      )
    : null
]
const candidateColumns = computed<DataTableColumns<ActivityCandidate>>(() => [
  { type: 'selection', disabled: () => props.closed },
  { title: t('marketing.discount.columns.name'), key: 'itemName', render: nameCell },
  { title: t('marketing.discount.columns.price'), key: 'price' },
  {
    title: '',
    key: 'join',
    align: 'right',
    render: (i) =>
      h(
        NButton,
        { text: true, type: 'primary', disabled: props.closed, onClick: () => join([i]) },
        () => t('marketing.discount.joinOne')
      )
  }
])
const reviewingColumns = computed<DataTableColumns<DiscountJoinedItem>>(() => [
  { title: t('marketing.discount.columns.name'), key: 'itemName' },
  {
    title: t('marketing.discount.columns.after'),
    key: 'discount',
    render: (i) => discounted(i.price, i.discount)
  },
  {
    title: '',
    key: 'cancel',
    align: 'right',
    render: (i) =>
      h(NButton, { text: true, type: 'error', onClick: () => cancel(i) }, () =>
        t('marketing.discount.cancel')
      )
  }
])
const partitionName = (id: string) => props.activity.partitions.find((p) => p.id === id)?.name
const acceptedColumns = computed<DataTableColumns<DiscountJoinedItem>>(() => [
  { title: t('marketing.discount.columns.name'), key: 'itemName' },
  {
    title: t('marketing.discount.columns.partition'),
    key: 'partitionId',
    render: (i) => partitionName(i.partitionId) ?? t('marketing.discount.defaultPartition')
  },
  {
    title: t('marketing.discount.columns.status'),
    key: 'status',
    render: (i) =>
      t(`marketing.discount.status.${partitionName(i.partitionId) ? i.partitionStatus : i.status}`)
  }
])

const candidates = computed(() => [...(data.data.value?.candidates ?? [])])
onMounted(() => void data.load())
defineExpose({ reload: () => data.load() })
</script>

<template>
  <NCard size="small" :title="t('marketing.discount.groupTitle')">
    <div class="standards">
      <b>{{ t('marketing.discount.standardsTitle') }}</b>
      <p v-for="s in standards" :key="s">{{ s }}</p>
    </div>
    <div class="tables">
      <div>
        <div class="tables__head">
          <b>{{ t('marketing.discount.candidates') }}</b>
          <NButton
            size="tiny"
            :disabled="closed || !selected.length"
            @click="join(candidates.filter((c) => selected.includes(c.itemId)))"
            >{{ t('marketing.discount.joinSelected') }}</NButton
          >
        </div>
        <NDataTable
          v-model:checked-row-keys="selected"
          :columns="candidateColumns"
          :scroll-x="tableScrollX(candidateColumns)"
          :data="candidates"
          :row-key="(i: ActivityCandidate) => i.itemId"
          :loading="data.loading.value"
          :max-height="280"
          size="small"
        />
      </div>
      <div>
        <div class="tables__head">
          <b>{{ t('marketing.discount.reviewing') }}</b>
        </div>
        <NDataTable
          :columns="reviewingColumns"
          :scroll-x="tableScrollX(reviewingColumns)"
          :data="reviewing"
          :max-height="280"
          size="small"
        />
      </div>
      <div>
        <div class="tables__head">
          <b>{{ t('marketing.discount.accepted') }}</b>
        </div>
        <NDataTable
          :columns="acceptedColumns"
          :scroll-x="tableScrollX(acceptedColumns)"
          :data="accepted"
          :max-height="280"
          size="small"
        />
      </div>
    </div>
  </NCard>
</template>

<style scoped>
.standards {
  display: grid;
  gap: 2px;
  margin: 0 0 var(--nw-sp-3);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.standards b {
  margin-bottom: var(--nw-sp-1);
  color: var(--nw-text);
}

.standards p {
  margin: 0;
}

.tables {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--nw-sp-3);
}

.tables__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 28px;
  margin-bottom: var(--nw-sp-1);
}

.tables :deep(.gap) {
  margin-left: var(--nw-sp-1);
}
</style>
