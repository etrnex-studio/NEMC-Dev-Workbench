<script setup lang="ts">
/** 远程搜索的单选：输入后 500 毫秒再搜索；当前值不在结果中时仍显示其名称。 */
import { computed, ref } from 'vue'
import { NSelect } from 'naive-ui'

export interface RemoteOption {
  id: string
  name: string
}

const props = defineProps<{
  value: RemoteOption | null
  search: (keyword: string) => Promise<RemoteOption[]>
  placeholder: string
  /** 搜索结果中有名称完全一致的项时自动选中。 */
  autoPickExact?: boolean
}>()
const emit = defineEmits<{ 'update:value': [value: RemoteOption | null] }>()
const results = ref<RemoteOption[]>([])
const loading = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

const options = computed(() => {
  const list = results.value.map((o) => ({ label: o.name, value: o.id }))
  const current = props.value
  return current && !list.some((o) => o.value === current.id)
    ? [{ label: current.name, value: current.id }, ...list]
    : list
})

function onSearch(keyword: string): void {
  clearTimeout(timer)
  timer = setTimeout(async () => {
    loading.value = true
    results.value = await props.search(keyword.trim())
    loading.value = false
    const exact = results.value.find((o) => o.name === keyword.trim())
    if (props.autoPickExact && exact && exact.id !== props.value?.id) emit('update:value', exact)
  }, 500)
}

function select(id: string | null): void {
  const found =
    results.value.find((o) => o.id === id) ?? (props.value?.id === id ? props.value : null)
  emit('update:value', found)
}
</script>

<template>
  <NSelect
    :value="value?.id ?? null"
    :options="options"
    :loading="loading"
    :placeholder="placeholder"
    filterable
    remote
    clearable
    @search="onSearch"
    @focus="() => results.length === 0 && onSearch('')"
    @update:value="select"
  />
</template>
