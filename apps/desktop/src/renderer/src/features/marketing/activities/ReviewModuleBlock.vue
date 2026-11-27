<script setup lang="ts">
/** 作品活动的一个参与分组：可参加的资源、审核中、已参与。 */
import { computed, h, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, NTag, type DataTableColumns } from 'naive-ui'
import type {
  ActivityCandidate,
  ReviewActivityView,
  ReviewJoinedItem
} from '../../../../../shared/dto/marketing'
import { useLoader } from '../../../composables/use-request'
import { activitiesApi } from './activities-api'
import { tableScrollX } from '../../../components/base/table-width'

type Module = ReviewActivityView['modules'][number]
const props = defineProps<{ activityId: string; module: Module; closed: boolean }>()
const emit = defineEmits<{ join: [item: ActivityCandidate] }>()
const { t } = useI18n()
const data = useLoader(() => activitiesApi.reviewModule(props.activityId, props.module.id))

const price = (i: ActivityCandidate) =>
  t(
    i.priceType === 'point'
      ? 'marketing.moduleActivity.emeralds'
      : 'marketing.moduleActivity.diamonds',
    { price: i.price }
  )
const candidateColumns = computed<DataTableColumns<ActivityCandidate>>(() => [
  {
    title: t('marketing.discount.columns.name'),
    key: 'itemName',
    render: (i) => [
      i.itemName,
      i.inAdPlan
        ? h(NTag, { size: 'tiny', bordered: false, type: 'warning', class: 'gap' }, () =>
            t('marketing.discount.adTag')
          )
        : null
    ]
  },
  { title: t('marketing.discount.columns.price'), key: 'price', render: price },
  {
    title: '',
    key: 'join',
    align: 'right',
    // 参与广告计划的资源不能参加作品活动，网页端是静默忽略，这里直接禁用并说明
    render: (i) =>
      i.inAdPlan
        ? t('marketing.moduleActivity.adPlanBlocked')
        : h(NButton, { text: true, type: 'primary', onClick: () => emit('join', i) }, () =>
            t('marketing.moduleActivity.add')
          )
  }
])
const nameColumns = computed<DataTableColumns<ReviewJoinedItem>>(() => [
  { title: t('marketing.discount.columns.name'), key: 'itemName' }
])
const reviewing = computed(() =>
  (data.data.value?.joined ?? []).filter((i) => i.status === 'reviewing')
)
const accepted = computed(() =>
  (data.data.value?.joined ?? []).filter((i) => i.status === 'accept')
)

onMounted(() => void data.load())
defineExpose({ reload: () => data.load() })
</script>

<template>
  <NCard size="small" :title="module.name">
    <p v-if="module.description" class="desc">{{ module.description }}</p>
    <div class="tables">
      <div>
        <b>{{ t('marketing.moduleActivity.candidates') }}</b>
        <p v-if="closed" class="desc">{{ t('marketing.moduleActivity.signEnded') }}</p>
        <NDataTable
          v-else
          :columns="candidateColumns"
          :scroll-x="tableScrollX(candidateColumns)"
          :data="[...(data.data.value?.candidates ?? [])]"
          :loading="data.loading.value"
          :max-height="280"
          size="small"
        />
      </div>
      <div>
        <b>{{ t('marketing.moduleActivity.reviewing') }}</b>
        <NDataTable
          :columns="nameColumns"
          :scroll-x="tableScrollX(nameColumns)"
          :data="reviewing"
          :max-height="280"
          size="small"
        />
      </div>
      <div>
        <b>{{ t('marketing.discount.accepted') }}</b>
        <NDataTable
          :columns="nameColumns"
          :scroll-x="tableScrollX(nameColumns)"
          :data="accepted"
          :max-height="280"
          size="small"
        />
      </div>
    </div>
  </NCard>
</template>

<style scoped>
.desc {
  margin: 0 0 var(--nw-sp-3);
  white-space: pre-wrap;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.tables {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--nw-sp-3);
}

.tables b {
  display: block;
  margin-bottom: var(--nw-sp-1);
}

.tables :deep(.gap) {
  margin-left: var(--nw-sp-1);
}
</style>
