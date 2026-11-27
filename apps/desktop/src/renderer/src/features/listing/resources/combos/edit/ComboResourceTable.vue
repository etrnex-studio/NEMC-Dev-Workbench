<script setup lang="ts">
/**
 * 整合包资源表：排序（核心模组固定第一，其余上移下移循环）、八列信息与取消关联、设置核心模组。
 * 只读时（详情页）没有排序箭头与操作列，“添加资源”按钮仍显示但禁用。
 */
import { computed, h } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, NTooltip, type DataTableColumns } from 'naive-ui'
import { ArrowDown, ArrowUp, Info, Plus, RefreshCw } from 'lucide-vue-next'
import type { ResourceCode } from '../../../../../../../shared/dto/resources'
import StatusTag from '../../StatusTag.vue'
import type { FormItem } from './combo-form'
import { MAX_ITEMS, moveItem, setCore } from './combo-rules'
import { priceLabel, typeTitle } from './labels'
import { tableScrollX } from '../../../../../components/base/table-width'

const props = defineProps<{
  items: readonly FormItem[]
  peTypes: readonly ResourceCode[]
  readonly?: boolean
  /** 合作整合包的参与者：不能同步核心、不能设置核心。 */
  partner?: boolean
  canAdd?: boolean
  title?: string
}>()
const emit = defineEmits<{
  'update:items': [items: FormItem[]]
  add: []
  sync: []
  unlink: [item: FormItem]
}>()
const { t } = useI18n()

const yesNo = (v: boolean) => t(v ? 'resources.common.yes' : 'resources.common.no')
const arrow = (icon: typeof ArrowUp, onClick: () => void) =>
  h(NButton, { size: 'tiny', quaternary: true, onClick }, () => h(icon, { size: 12 }))

function orderCell(row: FormItem, index: number) {
  if (props.readonly || row.core) return String(index + 1)
  const move = (step: -1 | 1) => emit('update:items', moveItem(props.items, index, step))
  return h('span', { class: 'order' }, [
    String(index + 1),
    arrow(ArrowUp, () => move(-1)),
    arrow(ArrowDown, () => move(1))
  ])
}

function actionsCell(row: FormItem) {
  const buttons = [
    h(NButton, { size: 'tiny', onClick: () => emit('unlink', row) }, () =>
      t('resources.combo.items.unlink')
    ),
    !row.core && !props.partner
      ? h(
          NButton,
          { size: 'tiny', onClick: () => emit('update:items', setCore(props.items, row.id)) },
          () => t('resources.combo.items.setCore')
        )
      : null
  ]
  return h('div', { class: 'ops' }, buttons)
}

const orderTitle = () =>
  h('span', { class: 'order-title' }, [
    t('resources.combo.items.order'),
    h(NTooltip, null, {
      trigger: () => h(Info, { size: 12 }),
      default: () => t('resources.combo.items.orderTip')
    })
  ])

const columns = computed<DataTableColumns<FormItem>>(() => [
  { title: orderTitle, key: 'order', width: 110, render: (r, i) => orderCell(r, i) },
  { title: t('resources.combo.items.name'), key: 'name', minWidth: 160 },
  { title: t('resources.combo.items.developer'), key: 'developer', width: 120 },
  {
    title: t('resources.combo.items.confirmed'),
    key: 'confirmed',
    width: 90,
    // 平台返回的行不读取开发者 ID，只能以 is_confirm 与本次由本人添加为准
    render: (r) => yesNo(r.confirmed || (r.mine === true && !props.partner))
  },
  {
    title: t('resources.combo.items.type'),
    key: 'typeId',
    width: 100,
    render: (r) => typeTitle(r.typeId, props.peTypes, t)
  },
  { title: t('resources.combo.items.core'), key: 'core', width: 110, render: (r) => yesNo(r.core) },
  {
    title: t('resources.combo.items.price'),
    key: 'price',
    width: 110,
    render: (r) => priceLabel(r.price, r.priceType, t)
  },
  {
    title: t('resources.combo.items.status'),
    key: 'status',
    width: 120,
    render: (r) => h(StatusTag, { status: r.status, set: 'item' })
  },
  ...(props.readonly
    ? []
    : [{ title: t('resources.common.actions'), key: 'actions', width: 200, render: actionsCell }])
])
</script>

<template>
  <NCard :title="title ?? t('resources.combo.items.title')" size="small">
    <template #header-extra>
      <div class="extra">
        <NButton v-if="!readonly && !partner" size="small" @click="emit('sync')"
          ><RefreshCw :size="14" />{{ t('resources.combo.items.sync') }}</NButton
        >
        <NButton
          size="small"
          type="primary"
          secondary
          :disabled="readonly || !canAdd || items.length >= MAX_ITEMS"
          @click="emit('add')"
          ><Plus :size="14" />{{ t('resources.combo.items.add') }}</NButton
        >
      </div>
    </template>
    <NDataTable
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="[...items]"
      :row-key="(r: FormItem) => r.id"
      size="small"
    >
      <template #empty>{{ t('resources.combo.items.empty') }}</template>
    </NDataTable>
  </NCard>
</template>

<style scoped>
.extra,
:deep(.ops),
:deep(.order),
:deep(.order-title) {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
}

.extra {
  gap: var(--nw-sp-2);
}
</style>
