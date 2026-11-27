<script setup lang="ts">
/** 库存编辑：添加商品、批量更新到橱窗与删除，操作列按状态组合（docs/internal/platform/features/pe-resources.md 二 §4）。 */
import { computed, h, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, type DataTableColumns } from 'naive-ui'
import type { GoodsRow } from '../../../../../../shared/dto/resources'
import { useLoader } from '../../../../composables/use-request'
import StatusTag from '../StatusTag.vue'
import { useNotice } from '../row-actions/use-notice'
import { lobbyApi } from '../resources-api'
import { useGoodsLabels } from './goods-labels'
import { stockOps, type StockOp } from './stock-ops'
import { useStockActions } from './use-stock-actions'
import { tableScrollX } from '../../../../components/base/table-width'

const props = defineProps<{ lobbyId: string }>()
const { t } = useI18n()
const router = useRouter()
const labels = useGoodsLabels()
const notice = useNotice()
const stock = useLoader(() => lobbyApi.stock(props.lobbyId))
const actions = useStockActions({
  lobbyId: () => props.lobbyId,
  rows: () => stock.data.value ?? [],
  reload: () => void stock.load()
})

const goTo = (name: string, goodsId: string) =>
  void router.push({ name, params: { lobbyId: props.lobbyId, goodsId } })

function opNode(row: GoodsRow, op: StockOp) {
  if (op.kind === 'text')
    return h('span', { class: ['op-text', { 'is-danger': op.danger }] }, t(op.key))
  const button = (label: string, onClick: () => void) =>
    h(NButton, { size: 'tiny', disabled: actions.busy.value, onClick }, () => label)
  if (op.kind === 'edit') return button(t(op.key), () => goTo('listingGoodsEdit', row.id))
  if (op.kind === 'detail')
    return button(t('resources.common.view'), () => goTo('listingGoodsDetail', row.id))
  if (op.kind === 'feedback')
    return button(t('resources.common.feedback'), () =>
      notice(row.rejectMessage, t('resources.common.feedbackTitle'))
    )
  return button(t(op.key), () => void actions.act(row, op.action))
}

const columns = computed<DataTableColumns<GoodsRow>>(() => [
  { type: 'selection' },
  {
    title: t('resources.lobby.show.image'),
    key: 'image',
    width: 90,
    render: (r) => (r.imageUrl ? h('img', { src: r.imageUrl, alt: '', class: 'thumb' }) : null)
  },
  {
    title: t('resources.lobby.show.name'),
    key: 'name',
    minWidth: 200,
    render: (r) => `${r.name} (${r.id})`
  },
  {
    title: t('resources.lobby.stock.price'),
    key: 'price',
    minWidth: 120,
    sorter: (a, b) => a.price - b.price,
    render: (r) => labels.price(r)
  },
  {
    title: t('resources.lobby.stock.status'),
    key: 'status',
    minWidth: 120,
    render: (r) => h(StatusTag, { status: r.status, set: 'goods' })
  },
  {
    title: t('resources.common.actions'),
    key: 'actions',
    minWidth: 260,
    align: 'right',
    render: (r) =>
      h(
        'div',
        { class: 'ops' },
        stockOps(r).map((op) => opNode(r, op))
      )
  }
])

onMounted(() => void stock.load())
</script>

<template>
  <NCard class="panel nw-rise" :style="{ '--i': 0 }">
    <div class="toolbar">
      <NButton type="primary" size="small" @click="goTo('listingGoodsEdit', 'new')">{{
        t('resources.lobby.stock.add')
      }}</NButton>
      <NButton size="small" :disabled="actions.busy.value" @click="actions.toWindow">{{
        t('resources.lobby.stock.toWindow')
      }}</NButton>
      <NButton size="small" :disabled="actions.busy.value" @click="actions.remove">{{
        t('resources.lobby.stock.remove')
      }}</NButton>
    </div>
    <NDataTable
      :checked-row-keys="actions.checked.value"
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="[...(stock.data.value ?? [])]"
      :loading="stock.loading.value"
      :row-key="(r: GoodsRow) => r.id"
      size="small"
      @update:checked-row-keys="(keys) => (actions.checked.value = keys.map(String))"
    />
  </NCard>
</template>

<style scoped>
.panel :deep(.n-card-content) {
  display: grid;
  gap: var(--nw-sp-3);
}

.toolbar {
  display: flex;
  gap: var(--nw-sp-2);
  flex-wrap: wrap;
}

:deep(.thumb) {
  width: 48px;
  height: 48px;
  object-fit: cover;
  border-radius: var(--nw-radius-sm);
}

:deep(.ops) {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: var(--nw-sp-1);
  flex-wrap: wrap;
}

:deep(.op-text) {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

:deep(.op-text.is-danger) {
  color: var(--nw-error);
}
</style>
