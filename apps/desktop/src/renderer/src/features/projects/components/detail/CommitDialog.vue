<script setup lang="ts">
/** 提交全部改动：提交说明必填。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NFormItem, NInput } from 'naive-ui'
import AppDialog from '../../../../components/base/AppDialog.vue'

const props = defineProps<{ show: boolean; busy: boolean }>()
const emit = defineEmits<{ close: []; submit: [message: string] }>()
const { t } = useI18n()
const message = ref('')
const valid = computed(() => message.value.trim().length > 0)

watch(
  () => props.show,
  (show) => show && (message.value = '')
)

function submit(): void {
  if (valid.value && !props.busy) emit('submit', message.value.trim())
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('projects.detail.commit.title')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <NFormItem :label="t('projects.detail.commit.message')" required :show-feedback="false">
      <NInput
        v-model:value="message"
        type="textarea"
        :autosize="{ minRows: 3, maxRows: 8 }"
        :placeholder="t('projects.detail.commit.placeholder')"
      />
    </NFormItem>
    <template #action>
      <div class="actions">
        <NButton :disabled="busy" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="!valid" :loading="busy" @click="submit">
          {{ t('projects.detail.commit.submit') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
