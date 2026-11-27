<script setup lang="ts">
/** 子部件：每个二级类别一个远程搜索下拉（输入防抖 300 毫秒），选项显示“名称/ID”。 */
import { reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NFormItem, NSelect } from 'naive-ui'
import { isOk } from '@workbench/shared'
import type { PersonaPart, PersonaTypeGroup } from '../../../../../../shared/dto/resources'
import { personaApi } from '../resources-api'

const props = defineProps<{
  groups: readonly PersonaTypeGroup[]
  /** 已选子部件的名称，用来显示初始选项。 */
  parts: readonly PersonaPart[]
  disabled?: boolean
}>()
/** 二级类别编号 → 已选子部件 ID。 */
const selected = defineModel<Record<number, string | null>>({ required: true })
const { t } = useI18n()

type Option = { label: string; value: string }
const options = reactive<Record<number, Option[]>>({})
const loading = reactive<Record<number, boolean>>({})
const timers = new Map<number, ReturnType<typeof setTimeout>>()

const toOption = (p: PersonaPart): Option => ({ label: `${p.name}/${p.id}`, value: p.id })

watch(
  () => props.parts,
  (parts) => {
    for (const part of parts) options[part.subTypeId] = [toOption(part)]
  },
  { immediate: true }
)

function onSearch(subTypeId: number, prefix: string): void {
  clearTimeout(timers.get(subTypeId))
  timers.set(
    subTypeId,
    setTimeout(async () => {
      loading[subTypeId] = true
      const result = await personaApi.candidates(prefix.trim(), subTypeId)
      loading[subTypeId] = false
      if (isOk(result)) options[subTypeId] = result.value.map(toOption)
    }, 300)
  )
}

function update(subTypeId: number, value: string | null): void {
  selected.value = { ...selected.value, [subTypeId]: value }
}
</script>

<template>
  <div class="parts">
    <section
      v-for="(group, gi) in groups"
      :key="group.id"
      class="parts__group nw-rise"
      :style="{ '--i': gi }"
    >
      <h4>{{ t('resources.persona.edit.parts', { group: group.title }) }}</h4>
      <NFormItem
        v-for="sub in group.subTypes"
        :key="sub.id"
        :label="sub.title"
        label-placement="left"
        :label-width="100"
        :show-feedback="false"
      >
        <NSelect
          :value="selected[sub.id] ?? null"
          filterable
          remote
          clearable
          size="small"
          :disabled="disabled"
          :options="options[sub.id] ?? []"
          :loading="loading[sub.id] ?? false"
          :placeholder="t('resources.persona.edit.partPlaceholder', { name: sub.title })"
          @search="(q: string) => onSearch(sub.id, q)"
          @update:value="(v: string | null) => update(sub.id, v)"
        />
      </NFormItem>
    </section>
  </div>
</template>

<style scoped>
.parts {
  display: grid;
  gap: var(--nw-sp-3);
}

.parts__group {
  display: grid;
  gap: var(--nw-sp-2);
}

.parts__group h4 {
  margin: 0;
  font-size: var(--nw-fs-sm);
  font-weight: 600;
  color: var(--nw-text-2);
}
</style>
