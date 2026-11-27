<script setup lang="ts">
/** 删除测试存档：存档的世界、包的联接与它的运行日志一起删除；源码不受影响。 */
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import AppDialog from '../../../../../components/base/AppDialog.vue'

defineProps<{ show: boolean; busy: boolean; name: string }>()
const emit = defineEmits<{ close: []; submit: [] }>()
const { t } = useI18n()
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('projects.testing.removeTitle')"
    size="sm"
    @close="emit('close')"
  >
    <p class="body">{{ t('projects.testing.removeContent', { name }) }}</p>
    <template #action>
      <div class="actions">
        <NButton :disabled="busy" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="error" :loading="busy" @click="emit('submit')">
          {{ t('projects.testing.remove') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.body {
  margin: 0;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
