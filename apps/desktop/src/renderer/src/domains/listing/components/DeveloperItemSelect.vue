<script setup lang="ts">
/** 开发者自身模组选择器：支持按名称与 ID 匹配并允许直接输入数字 ID，供各表单复用。 */
import { h, type VNodeChild } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSelect, type SelectOption } from 'naive-ui'
import type { ListingQuery } from '../../../../../shared/dto/listing'
import { useSessionStore } from '../../../stores/session.store'
import type { DeveloperItemOption, DeveloperSelectOption } from './developer-item-select'
import { useDeveloperItemSelect } from './use-developer-item-select'

const props = withDefaults(
  defineProps<{
    placeholder?: string
    statuses?: ListingQuery['statuses']
    types?: readonly number[]
    allowManualId?: boolean
    disabled?: boolean
    clearable?: boolean
    size?: 'tiny' | 'small' | 'medium' | 'large'
  }>(),
  {
    placeholder: '',
    statuses: () => [],
    types: () => [],
    allowManualId: true,
    disabled: false,
    clearable: true,
    size: 'small'
  }
)

const modelValue = defineModel<string>({ default: '' })
const emit = defineEmits<{ select: [item: DeveloperItemOption | null] }>()

const { t } = useI18n()
const session = useSessionStore()

const { options, loading, onSearch, onDropdownShow, onUpdateValue } = useDeveloperItemSelect({
  statuses: () => props.statuses,
  types: () => props.types,
  selectedId: () => modelValue.value,
  allowManualId: () => props.allowManualId,
  manualLabel: (id) => t('listing.itemSelect.manual', { id }),
  accountId: () => session.view?.activeId ?? null,
  onSelect: (next, matched) => {
    modelValue.value = next
    emit('select', matched)
  }
})

/** 菜单会挂到 body，选项内部直接用内联布局保证长名称截断且 ID 等宽右对齐。 */
function renderLabel(option: SelectOption): VNodeChild {
  const opt = option as unknown as DeveloperSelectOption
  if (opt.manual || !opt.name) {
    return h(
      'span',
      {
        style: {
          fontFamily: 'var(--nw-mono)',
          color: opt.manual ? 'var(--nw-primary)' : 'inherit'
        }
      },
      opt.label
    )
  }
  return h(
    'div',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        minWidth: 0,
        width: '100%'
      }
    },
    [
      h(
        'span',
        {
          title: opt.name,
          style: {
            flex: '1 1 auto',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }
        },
        opt.name
      ),
      h(
        'span',
        {
          style: {
            flex: 'none',
            fontFamily: 'var(--nw-mono)',
            fontSize: 'var(--nw-fs-xs)',
            color: 'var(--nw-text-3)',
            whiteSpace: 'nowrap'
          }
        },
        opt.value
      )
    ]
  )
}
</script>

<template>
  <NSelect
    :value="modelValue || null"
    :options="options"
    :render-label="renderLabel"
    :loading="loading"
    :disabled="disabled"
    :clearable="clearable"
    :size="size"
    :placeholder="placeholder || t('listing.itemSelect.placeholder')"
    :menu-props="{ class: 'nw-dev-item-menu' }"
    filterable
    remote
    @search="onSearch"
    @update:show="onDropdownShow"
    @update:value="onUpdateValue"
  >
    <template #empty>
      <span class="empty">{{ t('listing.itemSelect.empty') }}</span>
    </template>
  </NSelect>
</template>

<style scoped>
.empty {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}
</style>
