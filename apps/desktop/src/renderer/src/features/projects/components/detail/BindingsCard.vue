<script setup lang="ts">
/**
 * 关联的平台组件：名称、状态与所属账号。当前账号的组件按上架管理的规则显示操作（行内按钮与“⋯”菜单），
 * “解除关联”放在菜单末尾；其他账号的组件只能解除关联。可以新建平台组件。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NTag } from 'naive-ui'
import { Link, Plus } from 'lucide-vue-next'
import type { ListingAccount, ListingRowView } from '../../../../../../shared/dto/listing'
import RowActions, { type ExtraAction } from '../../../../domains/listing/actions/RowActions.vue'
import type { ActionKey } from '../../../../domains/listing/actions/row-actions'
import type { ComponentState } from '../../composables/use-component-states'
import ComponentRow from './platform/ComponentRow.vue'

const props = defineProps<{
  states: readonly ComponentState[]
  busy: boolean
  /** 组件 ID → 上架列表中的行；不属于当前账号或还没读到时没有。 */
  rows: ReadonlyMap<string, ListingRowView>
  account: ListingAccount | null
}>()
const emit = defineEmits<{
  bind: []
  create: []
  unbind: [componentId: string]
  action: [key: ActionKey, row: ListingRowView]
}>()
const { t } = useI18n()

const extra = computed<ExtraAction[]>(() => [
  { key: 'unbind', label: t('projects.detail.bindings.unbind'), danger: true, disabled: props.busy }
])

const rowOf = (s: ComponentState): ListingRowView | null =>
  s.binding.mine ? (props.rows.get(s.id) ?? null) : null

function act(s: ComponentState, key: ActionKey): void {
  const row = rowOf(s)
  if (row) emit('action', key, row)
}
</script>

<template>
  <NCard size="small" :title="t('projects.detail.bindings.title')">
    <template #header-extra>
      <div class="extra">
        <NButton size="small" @click="emit('create')">
          <template #icon><Plus :size="14" /></template>
          {{ t('projects.platform.create') }}
        </NButton>
        <NButton size="small" :loading="busy" @click="emit('bind')">
          <template #icon><Link :size="14" /></template>
          {{ t('projects.detail.bindings.bind') }}
        </NButton>
      </div>
    </template>
    <div v-if="states.length" class="bindings">
      <ComponentRow v-for="s in states" :key="s.id" :state="s">
        <NTag v-if="!s.binding.mine" size="small" :bordered="false">
          {{ t('projects.detail.bindings.others') }}
        </NTag>
        <RowActions
          :row="rowOf(s)"
          :account="account"
          :extra="extra"
          @action="(key: ActionKey) => act(s, key)"
          @extra="emit('unbind', s.id)"
        />
      </ComponentRow>
    </div>
    <p v-else class="muted">{{ t('projects.platform.emptyHint') }}</p>
  </NCard>
</template>

<style scoped>
.extra {
  display: flex;
  gap: var(--nw-sp-2);
}

.bindings {
  display: grid;
  gap: var(--nw-sp-3);
}

.muted {
  margin: 0;
  color: var(--nw-text-3);
}
</style>
