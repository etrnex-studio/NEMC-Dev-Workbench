<script setup lang="ts">
/**
 * 一个组件的操作：按状态显示的行内按钮与“⋯”菜单（显隐规则见 row-actions.ts），上架管理列表与项目平台页共用。
 * extra 追加在菜单末尾（例如项目页的“解除关联”）；没有任何菜单项时“⋯”置灰保留，各行对齐。
 */
import { computed, h } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDropdown, type DropdownOption } from 'naive-ui'
import { MoreHorizontal } from 'lucide-vue-next'
import type { ListingAccount, ListingRowView } from '../../../../../shared/dto/listing'
import { formatDateTimeMin } from '../../../lib/date-format'
import { rowActions, type ActionKey, type RowAction } from './row-actions'

export interface ExtraAction {
  readonly key: string
  readonly label: string
  readonly danger?: boolean
  readonly disabled?: boolean
}

const props = defineProps<{
  /** 为 null 时（例如不是当前账号的组件）只显示 extra。 */
  row: ListingRowView | null
  account: ListingAccount | null
  extra?: readonly ExtraAction[]
}>()
const emit = defineEmits<{ action: [key: ActionKey]; extra: [key: string] }>()
const { t } = useI18n()

const EXTRA_PREFIX = 'extra:'

const actions = computed<RowAction[]>(() =>
  props.row && props.account ? rowActions(props.row, props.account) : []
)
const inline = computed(() => actions.value.filter((a) => a.inline))

function tipOf(action: RowAction): string | undefined {
  if (action.key !== 'scheduled' || !props.row) return undefined
  return t('listing.actions.scheduledTip', { time: formatDateTimeMin(props.row.scheduledAt) })
}

const danger = (text: string) => () => h('span', { style: { color: 'var(--nw-error)' } }, text)

const options = computed<DropdownOption[]>(() => {
  const menu: DropdownOption[] = actions.value
    .filter((a) => !a.inline)
    .map((a) => {
      const tip = tipOf(a)
      return {
        key: a.key,
        label: t(`listing.actions.${a.key}`),
        disabled: a.disabled,
        extra: a.l3 ? 'L3' : undefined,
        props: tip ? { title: tip } : undefined
      }
    })
  const extra = (props.extra ?? []).map((e) => ({
    key: `${EXTRA_PREFIX}${e.key}`,
    label: e.danger ? danger(e.label) : e.label,
    disabled: e.disabled
  }))
  return menu.length && extra.length
    ? [...menu, { type: 'divider', key: 'divider' }, ...extra]
    : [...menu, ...extra]
})

function select(key: string): void {
  if (key.startsWith(EXTRA_PREFIX)) emit('extra', key.slice(EXTRA_PREFIX.length))
  else emit('action', key as ActionKey)
}
</script>

<template>
  <div class="ops">
    <NButton
      v-for="a in inline"
      :key="a.key"
      text
      size="small"
      :type="a.l3 ? 'warning' : 'primary'"
      @click="emit('action', a.key)"
    >
      {{ t(`listing.actions.${a.key}`) }}
    </NButton>
    <NDropdown
      v-if="options.length"
      :options="options"
      trigger="hover"
      placement="bottom-end"
      @select="select"
    >
      <NButton text size="small" :aria-label="t('listing.actions.more')">
        <MoreHorizontal :size="16" />
      </NButton>
    </NDropdown>
    <NButton v-else text size="small" disabled :aria-label="t('listing.actions.more')">
      <MoreHorizontal :size="16" />
    </NButton>
  </div>
</template>

<style scoped>
.ops {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--nw-sp-1) var(--nw-sp-3);
}
</style>
