<script setup lang="ts">
/** “一键生成占位图/视频”按钮：放在图片或视频板块的标题栏右侧，每个板块一个。 */
import { NButton } from 'naive-ui'
import { WandSparkles } from 'lucide-vue-next'

defineProps<{ label: string; loading?: boolean; disabled?: boolean }>()
const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <NButton
    size="small"
    secondary
    class="nw-pressable"
    :loading="loading"
    :disabled="disabled"
    @click="emit('click')"
  >
    <template #icon><WandSparkles :size="14" /></template>
    {{ label }}
  </NButton>
</template>
