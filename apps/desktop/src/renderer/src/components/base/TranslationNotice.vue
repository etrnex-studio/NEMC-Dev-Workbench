<script setup lang="ts">
/** 机器翻译提示：非源语言界面必须显示“未经人工复审，不确定准确性”。 */
import { NAlert } from 'naive-ui'
import { useI18n } from 'vue-i18n'

defineProps<{ closable?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <NAlert type="warning" :show-icon="true" :closable="closable" @close="emit('close')">
    {{ t('i18n.machineNotice') }}
  </NAlert>
</template>
