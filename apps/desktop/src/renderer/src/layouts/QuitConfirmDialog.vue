<script setup lang="ts">
/** 退出应用前存在运行中的开发测试时弹出：选择停止测试并退出、直接退出或取消。 */
import { useI18n } from 'vue-i18n'
import { NAlert, NButton } from 'naive-ui'
import type { QuitAction } from '../../../shared/dto/app'
import AppDialog from '../components/base/AppDialog.vue'

const props = defineProps<{ show: boolean; runningCount: number; busy: boolean }>()
const emit = defineEmits<{ decide: [action: QuitAction] }>()
const { t } = useI18n()

function decide(action: QuitAction): void {
  if (!props.busy) emit('decide', action)
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('shell.quitConfirm.title')"
    size="sm"
    :mask-closable="false"
    :closable="!busy"
    @close="decide('cancel')"
  >
    <div class="body">
      <NAlert type="warning" :show-icon="true">
        {{ t('shell.quitConfirm.message', { n: runningCount }) }}
      </NAlert>
      <p>{{ t('shell.quitConfirm.detail') }}</p>
    </div>
    <template #action>
      <div class="actions">
        <NButton :disabled="busy" @click="decide('cancel')">{{ t('common.cancel') }}</NButton>
        <NButton :disabled="busy" @click="decide('quit')">
          {{ t('shell.quitConfirm.quitAnyway') }}
        </NButton>
        <NButton type="warning" :loading="busy" @click="decide('stop-and-quit')">
          {{ t('shell.quitConfirm.stopAndQuit') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.body {
  display: grid;
  gap: var(--nw-sp-3);
}

.body p {
  margin: 0;
  color: var(--nw-text-2);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
