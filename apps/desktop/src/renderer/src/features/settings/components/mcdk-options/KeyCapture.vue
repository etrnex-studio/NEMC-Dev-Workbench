<script setup lang="ts">
/** 快捷键录入：点击后按下一个键即绑定，Esc 取消；可以清除为不绑定。 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { codeOf, nameOf } from './key-codes'

defineProps<{ value: number | null }>()
const emit = defineEmits<{ 'update:value': [value: number | null] }>()
const { t } = useI18n()
const capturing = ref(false)

function onKey(event: KeyboardEvent): void {
  if (!capturing.value) return
  event.preventDefault()
  if (event.code === 'Escape') {
    capturing.value = false
    return
  }
  const code = codeOf(event.code)
  if (code === null) return
  capturing.value = false
  emit('update:value', code)
}
</script>

<template>
  <NButton
    size="small"
    class="key"
    :type="capturing ? 'primary' : 'default'"
    :ghost="capturing"
    @click="capturing = !capturing"
    @keydown="onKey"
    @blur="capturing = false"
  >
    {{
      capturing
        ? t('settings.mcdkOptions.fields.keyCapture')
        : value === null
          ? t('settings.mcdkOptions.fields.keyUnbound')
          : t('settings.mcdkOptions.fields.keyValue', { name: nameOf(value), code: value })
    }}
  </NButton>
  <NButton size="small" quaternary :disabled="value === null" @click="emit('update:value', null)">
    {{ t('settings.mcdkOptions.fields.keyClear') }}
  </NButton>
</template>

<style scoped>
.key {
  min-width: 120px;
  font-family: var(--nw-mono);
}
</style>
