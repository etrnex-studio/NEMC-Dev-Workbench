<script setup lang="ts">
/** 开发者向官方提交问题反馈，或在已有反馈上继续沟通（docs/internal/platform/features/feedback-messages.md §6.2）。 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NForm, NFormItem, NInput, NSelect } from 'naive-ui'
import { CircleCheck } from 'lucide-vue-next'
import { DEV_FEEDBACK_TYPES, type DevFeedbackType } from '../../../../../shared/dto/community'
import { useRequest } from '../../../composables/use-request'
import { messagesApi } from '../messages-api'

const props = defineProps<{ continueId: string | null }>()
const emit = defineEmits<{ history: [feedbackId: string]; restart: [] }>()
const { t } = useI18n()
const { run } = useRequest()

const TYPES = Object.keys(DEV_FEEDBACK_TYPES) as DevFeedbackType[]
const form = reactive({
  type: 'suggestion' as DevFeedbackType,
  functionKey: 'modsdk',
  desc: '',
  contact: ''
})
const showContact = ref(false)
const submitting = ref(false)
const error = ref('')
const done = ref<string | null>(null)

const functions = computed(() => DEV_FEEDBACK_TYPES[form.type].functions)
const typeOptions = computed(() =>
  TYPES.map((key) => ({ value: key, label: t(`community.support.form.types.${key}`) }))
)
const functionOptions = computed(() =>
  functions.value.map((f) => ({
    value: f.key,
    label: t(`community.support.form.functions.${f.key}`)
  }))
)

// 切换类型时功能类别回到该类型的第一项；只有一项时锁定
watch(
  () => form.type,
  () => (form.functionKey = functions.value[0]?.key ?? '')
)
watch(
  () => props.continueId,
  () => {
    done.value = null
    form.desc = ''
  }
)

async function send(): Promise<string | undefined> {
  const desc = form.desc.trim()
  if (props.continueId) {
    const id = props.continueId
    const ok = await run(() => messagesApi.continueFeedback(id, desc))
    return ok === undefined ? undefined : id
  }
  const result = await run(() =>
    messagesApi.submit({
      type: form.type,
      functionKey: form.functionKey,
      desc,
      contact: showContact.value ? form.contact.trim() : ''
    })
  )
  return result?.feedbackId
}

async function submit(): Promise<void> {
  if (!form.desc.trim()) {
    error.value = t('community.support.form.descRequired')
    return
  }
  submitting.value = true
  try {
    const id = await send()
    if (id !== undefined) done.value = id
  } finally {
    submitting.value = false
  }
}

function again(): void {
  done.value = null
  form.desc = ''
  emit('restart')
}
</script>

<template>
  <Transition name="nw-page" mode="out-in">
    <div v-if="done !== null" key="done" class="done">
      <CircleCheck :size="40" class="done__icon" />
      <div class="done__title">{{ t('community.support.form.received') }}</div>
      <div v-if="done" class="done__id nw-selectable">
        {{ t('community.support.form.feedbackId', { id: done }) }}
      </div>
      <div class="done__actions">
        <NButton v-if="done" @click="emit('history', done)">{{
          t('community.support.form.viewHistory')
        }}</NButton>
        <NButton type="primary" @click="again">{{ t('community.support.form.again') }}</NButton>
      </div>
    </div>
    <div v-else key="form" class="form">
      <div v-if="continueId" class="form__head">
        <h3 class="form__title nw-selectable">
          {{ t('community.support.form.continueTitle', { id: continueId }) }}
        </h3>
        <NButton size="small" @click="emit('history', continueId)">{{
          t('community.support.form.viewHistory')
        }}</NButton>
      </div>
      <NAlert type="info" :show-icon="false">{{ t('community.support.form.notice') }}</NAlert>
      <NForm label-placement="left" label-width="auto" class="form__body">
        <template v-if="!continueId">
          <NFormItem :label="t('community.support.form.type')">
            <NSelect v-model:value="form.type" :options="typeOptions" />
          </NFormItem>
          <NFormItem :label="t('community.support.form.function')">
            <NSelect
              v-model:value="form.functionKey"
              :options="functionOptions"
              :disabled="functionOptions.length === 1"
            />
          </NFormItem>
        </template>
        <NFormItem
          :label="t('community.support.form.desc')"
          :validation-status="error ? 'error' : undefined"
          :feedback="error"
        >
          <NInput
            v-model:value="form.desc"
            type="textarea"
            :rows="12"
            :maxlength="2000"
            show-count
            :placeholder="t('community.support.form.descPlaceholder')"
            @update:value="error = ''"
          />
        </NFormItem>
        <NFormItem v-if="!continueId" :label="t('community.support.form.contact')">
          <NInput
            v-if="showContact"
            v-model:value="form.contact"
            :maxlength="100"
            :placeholder="t('community.support.form.contactPlaceholder')"
          />
          <NButton v-else text type="primary" @click="showContact = true">{{
            t('community.support.form.otherContact')
          }}</NButton>
        </NFormItem>
      </NForm>
      <p class="form__hint">{{ t('community.support.form.attachmentHint') }}</p>
      <div class="form__actions">
        <NButton type="primary" :loading="submitting" @click="submit">{{
          t('community.support.form.submit')
        }}</NButton>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--nw-sp-3);
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
}

.form__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.form__title {
  margin: 0;
  font-size: var(--nw-fs-md);
  font-weight: 600;
}

.form__body {
  margin-top: var(--nw-sp-2);
}

.form__hint {
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.form__actions {
  display: flex;
  justify-content: flex-end;
}

.done {
  display: grid;
  justify-items: center;
  gap: var(--nw-sp-2);
  padding: 48px var(--nw-sp-4);
  text-align: center;
}

.done__icon {
  color: var(--nw-success);
}

.done__title {
  font-size: var(--nw-fs-md);
  font-weight: 600;
}

.done__id {
  font-family: var(--nw-mono);
  color: var(--nw-text-2);
}

.done__actions {
  display: flex;
  gap: var(--nw-sp-2);
  margin-top: var(--nw-sp-2);
}
</style>
