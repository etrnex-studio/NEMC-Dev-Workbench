<script setup lang="ts">
/** 插件卸载确认弹窗：可选一并删除插件数据。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCheckbox } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'

const props = defineProps<{ show: boolean; name: string; busy: boolean }>()
const emit = defineEmits<{ close: []; confirm: [removeData: boolean] }>()

const { t } = useI18n()
const removeData = ref(false)

watch(
  () => props.show,
  (open) => {
    if (!open) removeData.value = false
  }
)

function confirm(): void {
  emit('confirm', removeData.value)
}
</script>

<template>
  <AppDialog :show="show" :title="t('plugins.uninstall.title')" size="sm" @close="emit('close')">
    <div class="uninstall-body">
      <p>{{ t('plugins.uninstall.confirm', { name }) }}</p>
      <NCheckbox v-model:checked="removeData">
        {{ t('plugins.uninstall.removeData') }}
      </NCheckbox>
    </div>
    <template #action>
      <div class="uninstall-actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="error" :loading="busy" @click="confirm">
          {{ t('plugins.actions.uninstall') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.uninstall-body {
  display: grid;
  gap: var(--nw-sp-3);
}

.uninstall-body p {
  margin: 0;
  color: var(--nw-text-2);
}

.uninstall-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
