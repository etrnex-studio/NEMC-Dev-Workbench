<script setup lang="ts">
/** 填写原因（申请加急、免审弱下架）：原因必填，未填时在输入框下提示；提交由调用方完成。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'

const props = defineProps<{
  show: boolean
  title: string
  /** 输入框上方的说明，例如剩余次数。 */
  message?: string
  placeholder?: string
  /** 未填写时的提示。 */
  required: string
  maxlength: number
  busy?: boolean
}>()
const emit = defineEmits<{ close: []; submit: [reason: string] }>()
const { t } = useI18n()
const text = ref('')
const invalid = ref(false)

watch(
  () => props.show,
  () => {
    text.value = ''
    invalid.value = false
  }
)

function submit(): void {
  const reason = text.value.trim()
  if (!reason) return void (invalid.value = true)
  emit('submit', reason)
}
</script>

<template>
  <AppDialog :show="show" :title="title" size="sm" :mask-closable="false" @close="emit('close')">
    <div class="reason">
      <p v-if="message" class="reason__message">{{ message }}</p>
      <NInput
        v-model:value="text"
        type="textarea"
        :placeholder="placeholder ?? ''"
        :autosize="{ minRows: 3, maxRows: 8 }"
        :maxlength="maxlength"
        show-count
        :status="invalid ? 'error' : undefined"
        @input="invalid = false"
      />
      <Transition name="nw-fade">
        <small v-if="invalid" class="reason__error">{{ required }}</small>
      </Transition>
    </div>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="busy" @click="submit">{{ t('common.confirm') }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.reason {
  display: grid;
  gap: var(--nw-sp-2);
}

.reason__message {
  margin: 0;
  white-space: pre-wrap;
  color: var(--nw-text-2);
}

.reason__error {
  color: var(--nw-error);
  font-size: var(--nw-fs-xs);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
