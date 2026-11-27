<script setup lang="ts">
/** 可参与模组：按 ID 或名称筛选、服务端分页；行内“立即报名”，表头“批量报名”。 */
import { computed, h, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDataTable, NInput, type DataTableColumns } from 'naive-ui'
import type { IncentiveValidItem } from '../../../../../shared/dto/incentive'
import { tableScrollX } from '../../../components/base/table-width'
import { useLoader } from '../../../composables/use-request'
import { incentiveApi } from '../incentive-api'

const props = defineProps<{ activityId: string }>()
const emit = defineEmits<{ add: [items: IncentiveValidItem[]] }>()
const { t } = useI18n()
const page = ref(1)
const pageSize = ref(10)
const itemId = ref('')
const itemName = ref('')
const checked = ref<string[]>([])
const rows = useLoader(() =>
  incentiveApi.validItems({
    id: props.activityId,
    start: (page.value - 1) * pageSize.value,
    span: pageSize.value,
    itemId: itemId.value,
    itemName: itemName.value
  })
)

function search(): void {
  page.value = 1
  void rows.load()
}

function reset(): void {
  itemId.value = ''
  itemName.value = ''
  search()
}

function addChecked(): void {
  const items = rows.data.value?.items ?? []
  emit(
    'add',
    items.filter((i) => checked.value.includes(i.itemId))
  )
}

const columns = computed<DataTableColumns<IncentiveValidItem>>(() => [
  { type: 'selection' },
  { title: t('incentive.submit.valid'), key: 'itemName', minWidth: 160 },
  { title: t('incentive.submit.price'), key: 'price', width: 90 },
  {
    title: () =>
      h(NButton, { text: true, type: 'primary', onClick: addChecked }, () =>
        t('incentive.submit.addBatch')
      ),
    key: 'actions',
    width: 110,
    render: (row) =>
      h(NButton, { text: true, type: 'primary', onClick: () => emit('add', [row]) }, () =>
        t('incentive.submit.add')
      )
  }
])

const pagination = computed(() => ({
  page: page.value,
  pageSize: pageSize.value,
  pageSizes: [10, 20, 50],
  showSizePicker: true,
  showQuickJumper: true,
  itemCount: rows.data.value?.total ?? 0,
  prefix: ({ itemCount }: { itemCount?: number }) => t('incentive.total', { n: itemCount ?? 0 }),
  onUpdatePage: (p: number) => {
    page.value = p
    void rows.load()
  },
  onUpdatePageSize: (size: number) => {
    pageSize.value = size
    search()
  }
}))

void rows.load()
</script>

<template>
  <div class="valid">
    <div class="valid__filters">
      <NInput
        v-model:value="itemId"
        size="small"
        clearable
        :placeholder="t('incentive.submit.idPlaceholder')"
        @keyup.enter="search"
      />
      <NInput
        v-model:value="itemName"
        size="small"
        clearable
        :placeholder="t('incentive.submit.namePlaceholder')"
        @keyup.enter="search"
      />
      <NButton size="small" type="primary" @click="search">{{
        t('incentive.submit.search')
      }}</NButton>
      <NButton size="small" @click="reset">{{ t('incentive.submit.reset') }}</NButton>
    </div>
    <NDataTable
      v-model:checked-row-keys="checked"
      remote
      size="small"
      :columns="columns"
      :data="[...(rows.data.value?.items ?? [])]"
      :row-key="(r: IncentiveValidItem) => r.itemId"
      :loading="rows.loading.value"
      :pagination="pagination"
      :scroll-x="tableScrollX(columns)"
    />
  </div>
</template>

<style scoped>
.valid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-2);
}

.valid__filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto auto;
  gap: var(--nw-sp-2);
}
</style>
