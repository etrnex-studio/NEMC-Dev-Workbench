<script setup lang="ts">
/**
 * 添加资源到整合包：上方为已选资源，下方为本人的手机版资源列表（搜索名称/ID 与资源类别）。
 * 添加时逐条检查数量上限与地图、联机大厅的组合限制（combo-rules.ts）。
 */
import { computed, h, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NDataTable,
  NInput,
  NSelect,
  NTag,
  useMessage,
  type DataTableColumns
} from 'naive-ui'
import { X } from 'lucide-vue-next'
import type { ComboPeItem, ResourceCode } from '../../../../../../../shared/dto/resources'
import AppDialog from '../../../../../components/base/AppDialog.vue'
import { useLoader } from '../../../../../composables/use-request'
import { formatDateTimeMin } from '../../../../../lib/date-format'
import { comboApi } from '../../resources-api'
import type { FormItem } from './combo-form'
import { addBlocker, MAX_ITEMS } from './combo-rules'
import { typeTitle } from './labels'
import { tableScrollX } from '../../../../../components/base/table-width'

const props = defineProps<{
  show: boolean
  existing: readonly FormItem[]
  peTypes: readonly ResourceCode[]
  newPriceRankSwitch: boolean
}>()
const emit = defineEmits<{ close: []; confirm: [items: ComboPeItem[]] }>()
const { t } = useI18n()
const message = useMessage()
const TYPES = [1, 2, 3, 4, 5, 6, 7]
const keyword = ref('')
const types = ref<string[]>([])
const page = ref(1)
const selected = ref<ComboPeItem[]>([])

const query = () => ({
  keyword: keyword.value.trim(),
  types: types.value.filter((v) => v !== 'all').map(Number),
  start: (page.value - 1) * 10,
  span: 10
})
const rows = useLoader(() => comboApi.peItems(query()))

watch(
  () => props.show,
  (show) => {
    if (!show) return
    selected.value = []
    page.value = 1
    void rows.load()
  }
)

const typeOptions = computed(() => [
  { value: 'all', label: t('resources.combo.pick.allTypes') },
  ...TYPES.map((id) => ({ value: String(id), label: t(`resources.types.t${id}`) }))
])
const full = computed(() => props.existing.length + selected.value.length >= MAX_ITEMS)

function add(item: ComboPeItem): void {
  const count = props.existing.length + selected.value.length + 1
  if (count > MAX_ITEMS)
    return void message.warning(
      t('resources.combo.pick.limit', { n: selected.value.length + 1, m: count })
    )
  const blocker = addBlocker([...props.existing, ...selected.value], item)
  if (blocker) return void message.warning(t(`resources.combo.pick.${blocker}`))
  selected.value = [...selected.value, item]
}

function nameCell(r: ComboPeItem) {
  const tag = (key: string) =>
    h(NTag, { size: 'small', bordered: false, type: 'warning' }, () => t(key))
  return h('span', { class: 'name' }, [
    r.name,
    props.newPriceRankSwitch && r.priceRank === -100
      ? tag('resources.combo.pick.unfinished')
      : null,
    r.earlyAccess ? tag('resources.combo.pick.earlyAccess') : null
  ])
}

const columns = computed<DataTableColumns<ComboPeItem>>(() => [
  { title: t('resources.combo.pick.name'), key: 'name', minWidth: 200, render: nameCell },
  {
    title: t('resources.combo.pick.typeColumn'),
    key: 'typeId',
    width: 110,
    render: (r) => typeTitle(r.typeId, props.peTypes, t)
  },
  {
    title: t('resources.combo.pick.createdAt'),
    key: 'createdAt',
    width: 150,
    render: (r) => formatDateTimeMin(r.createdAt)
  },
  {
    title: t('resources.combo.pick.reviewAppliedAt'),
    key: 'reviewAppliedAt',
    width: 150,
    render: (r) => formatDateTimeMin(r.reviewAppliedAt)
  },
  {
    title: t('resources.common.actions'),
    key: 'actions',
    width: 80,
    render: (r) =>
      h(NButton, { size: 'tiny', disabled: full.value, onClick: () => add(r) }, () =>
        t('resources.combo.pick.add')
      )
  }
])

const pagination = computed(() => ({
  page: page.value,
  pageSize: 10,
  itemCount: rows.data.value?.total ?? 0,
  showQuickJumper: true,
  prefix: ({ itemCount }: { itemCount?: number }) =>
    t('resources.common.total', { n: itemCount ?? 0 }),
  onUpdatePage: (p: number) => {
    page.value = p
    void rows.load()
  }
}))

function search(): void {
  page.value = 1
  void rows.load()
}
</script>

<template>
  <AppDialog :show="show" :title="t('resources.combo.pick.title')" size="xl" @close="emit('close')">
    <div class="pick">
      <section class="pick__selected">
        <span class="pick__label">{{ t('resources.combo.pick.selected') }}</span>
        <TransitionGroup name="nw-fade" tag="div" class="pick__chips">
          <NInput
            v-for="item in selected"
            :key="item.id"
            :value="item.name"
            readonly
            size="small"
            class="pick__chip"
          >
            <template #suffix>
              <X
                :size="14"
                class="pick__remove"
                @click="selected = selected.filter((s) => s !== item)"
              />
            </template>
          </NInput>
        </TransitionGroup>
        <NButton
          type="primary"
          size="small"
          :disabled="!selected.length"
          @click="emit('confirm', selected)"
          >{{ t('resources.common.confirm') }}</NButton
        >
      </section>
      <div class="pick__search">
        <NInput
          v-model:value="keyword"
          clearable
          size="small"
          class="pick__keyword"
          :placeholder="t('resources.combo.pick.keywordPlaceholder')"
          @keyup.enter="search"
        />
        <NSelect
          v-model:value="types"
          multiple
          clearable
          size="small"
          max-tag-count="responsive"
          class="pick__types"
          :options="typeOptions"
          :placeholder="t('resources.combo.pick.type')"
        />
        <NButton size="small" type="primary" secondary @click="search">{{
          t('resources.common.search')
        }}</NButton>
      </div>
      <NDataTable
        remote
        :columns="columns"
        :scroll-x="tableScrollX(columns)"
        :data="[...(rows.data.value?.items ?? [])]"
        :loading="rows.loading.value"
        :row-key="(r: ComboPeItem) => r.id"
        :pagination="pagination"
        size="small"
      />
    </div>
  </AppDialog>
</template>

<style scoped>
.pick {
  display: grid;
  gap: var(--nw-sp-3);
}

.pick__selected,
.pick__search {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.pick__label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.pick__chips {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.pick__chip {
  width: 180px;
}

.pick__remove {
  cursor: pointer;
  color: var(--nw-text-3);
  transition: color var(--nw-dur) var(--nw-ease);
}

.pick__remove:hover {
  color: var(--nw-error);
}

.pick__keyword {
  width: 220px;
}

.pick__types {
  width: 260px;
}

:deep(.name) {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-1);
}
</style>
