<script setup lang="ts">
/** 删除资源库内的项目：文件移到系统回收站，需要输入项目名确认；有开发测试运行时提示先停止再删除。 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NFormItem, NInput } from 'naive-ui'
import { isOk } from '@workbench/shared'
import { isRunning } from '../../../../../../shared/dto/testing'
import AppDialog from '../../../../components/base/AppDialog.vue'
import { subscribe } from '../../../../ipc/client'
import { projectsApi } from '../../projects-api'

const props = defineProps<{ show: boolean; busy: boolean; projectId: string; name: string }>()
const emit = defineEmits<{ close: []; submit: [confirmName: string, stopRunning: boolean] }>()
const { t } = useI18n()
const typed = ref('')
const runningCount = ref(0)
const matches = computed(() => typed.value === props.name)
const hasRunning = computed(() => runningCount.value > 0)

async function refreshRunning(): Promise<void> {
  if (!props.projectId) return void (runningCount.value = 0)
  const overview = await projectsApi.testingOverview(props.projectId)
  if (!isOk(overview)) return
  runningCount.value = overview.value.saves.filter(
    (s) => s.instance !== null && isRunning(s.instance.state)
  ).length
}

const unsub = subscribe('testing:changed', (e) => {
  if (props.show && e.projectId === props.projectId) void refreshRunning()
})
onBeforeUnmount(unsub)

watch(
  () => props.show,
  (show) => {
    if (!show) return
    typed.value = ''
    runningCount.value = 0
    void refreshRunning()
  }
)

function submit(): void {
  if (matches.value && !props.busy) emit('submit', typed.value, hasRunning.value)
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('projects.detail.delete.title')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <div class="body">
      <p>{{ t('projects.detail.delete.content') }}</p>
      <NAlert v-if="hasRunning" type="warning" :show-icon="true">
        {{ t('projects.detail.delete.runningWarning', { n: runningCount }) }}
      </NAlert>
      <NFormItem :label="t('projects.detail.delete.prompt', { name })" :show-feedback="false">
        <NInput v-model:value="typed" :placeholder="name" @keyup.enter="submit" />
      </NFormItem>
    </div>
    <template #action>
      <div class="actions">
        <NButton :disabled="busy" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="error" :disabled="!matches" :loading="busy" @click="submit">
          {{
            hasRunning
              ? t('projects.detail.delete.stopAndSubmit')
              : t('projects.detail.delete.submit')
          }}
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
