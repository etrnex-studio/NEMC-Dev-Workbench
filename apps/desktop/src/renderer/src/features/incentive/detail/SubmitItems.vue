<script setup lang="ts">
/** 活动模组提交：报名上限（可收起）、可参与模组、已报名模组（可取消）与已参与模组。 */
import { computed, h, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, type DataTableColumns } from 'naive-ui'
import { ChevronDown, ChevronUp } from 'lucide-vue-next'
import type { IncentiveSubmittedItem } from '../../../../../shared/dto/incentive'
import { tableScrollX } from '../../../components/base/table-width'
import { useSubmitItems } from './use-submit-items'
import ValidItemsTable from './ValidItemsTable.vue'

const props = defineProps<{
  activityId: string
  submitted: readonly IncentiveSubmittedItem[]
  max: number
}>()
const emit = defineEmits<{ refresh: [] }>()
const { t } = useI18n()
const expanded = ref(true)
const checked = ref<string[]>([])
const { reviewing, accepted, add, remove } = useSubmitItems(
  toRef(props, 'activityId'),
  toRef(props, 'submitted'),
  () => {
    checked.value = []
    emit('refresh')
  }
)
const count = computed(() => reviewing.value.length + accepted.value.length)

const reviewingColumns = computed<DataTableColumns<IncentiveSubmittedItem>>(() => [
  { type: 'selection' },
  { title: t('incentive.submit.reviewing'), key: 'itemName', minWidth: 160 },
  { title: t('incentive.submit.price'), key: 'price', width: 90 },
  {
    title: () =>
      h(NButton, { text: true, type: 'primary', onClick: () => remove(checked.value) }, () =>
        t('incentive.submit.removeBatch')
      ),
    key: 'actions',
    width: 110,
    render: (row) =>
      h(NButton, { text: true, type: 'error', onClick: () => remove([row.itemId]) }, () =>
        t('incentive.submit.remove')
      )
  }
])
const acceptedColumns = computed<DataTableColumns<IncentiveSubmittedItem>>(() => [
  { title: t('incentive.submit.accepted'), key: 'itemName', minWidth: 160 },
  { title: t('incentive.submit.price'), key: 'price', width: 90 }
])
const localPage = { pageSize: 10 }
</script>

<template>
  <div class="submit">
    <button v-if="max > 0" type="button" class="submit__limit" @click="expanded = !expanded">
      <component :is="expanded ? ChevronUp : ChevronDown" :size="14" />
      <span>{{ t('incentive.submit.limit') }}</span>
      <b :class="{ 'is-full': count >= max }">{{ `${count}/${max}` }}</b>
    </button>
    <Transition name="nw-fade">
      <div v-show="expanded" class="submit__body">
        <ValidItemsTable :activity-id="activityId" @add="add" />
        <div class="submit__lists">
          <NDataTable
            v-model:checked-row-keys="checked"
            size="small"
            :columns="reviewingColumns"
            :data="[...reviewing]"
            :row-key="(r: IncentiveSubmittedItem) => r.itemId"
            :pagination="reviewing.length > 10 ? localPage : false"
            :scroll-x="tableScrollX(reviewingColumns)"
          />
          <NDataTable
            size="small"
            :columns="acceptedColumns"
            :data="[...accepted]"
            :row-key="(r: IncentiveSubmittedItem) => r.itemId"
            :pagination="accepted.length > 10 ? localPage : false"
            :scroll-x="tableScrollX(acceptedColumns)"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.submit {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-3);
}

.submit__limit {
  display: inline-flex;
  align-items: center;
  justify-self: start;
  gap: var(--nw-sp-1);
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--nw-text-2);
  cursor: pointer;
}

.submit__limit b {
  font-variant-numeric: tabular-nums;
  color: var(--nw-text);
}

.submit__limit b.is-full {
  color: var(--nw-error);
}

.submit__body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-3);
}

.submit__lists {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: var(--nw-sp-3);
  align-items: start;
}
</style>
