<script setup lang="ts">
/** 删除资源库内的项目：文件移到系统回收站，需要输入项目名确认。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NFormItem, NInput } from 'naive-ui'
import AppDialog from '../../../../components/base/AppDialog.vue'

const props = defineProps<{ show: boolean; busy: boolean; name: string }>()
const emit = defineEmits<{ close: []; submit: [confirmName: string] }>()
const { t } = useI18n()
const typed = ref('')
const matches = computed(() => typed.value === props.name)

watch(
  () => props.show,
  (show) => show && (typed.value = '')
)

function submit(): void {
  if (matches.value && !props.busy) emit('submit', typed.value)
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
      <NFormItem :label="t('projects.detail.delete.prompt', { name })" :show-feedback="false">
        <NInput v-model:value="typed" :placeholder="name" @keyup.enter="submit" />
      </NFormItem>
    </div>
    <template #action>
      <div class="actions">
        <NButton :disabled="busy" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="error" :disabled="!matches" :loading="busy" @click="submit">
          {{ t('projects.detail.delete.submit') }}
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
