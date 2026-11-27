<script setup lang="ts">
/** 是/否单选；未选择时为 null。labels 可换成“开启/关闭”等。 */
import { useI18n } from 'vue-i18n'
import { NRadio, NRadioGroup } from 'naive-ui'

const props = defineProps<{
  value: boolean | null
  disabled?: boolean
  labels?: readonly [string, string]
}>()
const emit = defineEmits<{ 'update:value': [value: boolean] }>()
const { t } = useI18n()
</script>

<template>
  <NRadioGroup
    :value="props.value === null ? null : props.value ? 1 : 0"
    :disabled="disabled"
    @update:value="(v: number) => emit('update:value', v === 1)"
  >
    <NRadio :value="1">{{ labels?.[0] ?? t('editor.common.yes') }}</NRadio>
    <NRadio :value="0">{{ labels?.[1] ?? t('editor.common.no') }}</NRadio>
  </NRadioGroup>
</template>
