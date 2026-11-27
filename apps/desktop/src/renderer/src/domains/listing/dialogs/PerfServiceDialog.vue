<script setup lang="ts">
/** 性能优化服务：可申请（1）、排队中（2）、追问期（4）三种界面，附件最多 5 张（components.md §4.3.15）。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, NSpin, useMessage } from 'naive-ui'
import type {
  ListingRowView,
  PerfServiceAction,
  UploadedAttachment
} from '../../../../../shared/dto/listing'
import AppDialog from '../../../components/base/AppDialog.vue'
import UploadSlot from '../../../components/domain/UploadSlot.vue'
import { useRequest } from '../../../composables/use-request'
import { listingApi } from '../listing-api'

const MAX_ATTACHMENTS = 5

const props = defineProps<{ row: ListingRowView | null; monthly: number; remain: number }>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t } = useI18n()
const message = useMessage()
const { run } = useRequest()
const feedback = ref('')
const attachments = ref<UploadedAttachment[]>([])
const picking = ref(false)
const busy = ref(false)

// 只有排队中与追问期有单独的界面，其余按可申请处理
const status = computed(() => {
  const value = props.row?.perfServiceStatus ?? 1
  return value === 2 || value === 4 ? value : 1
})
const intro = computed(() =>
  t(`listing.dialogs.perfService.status${status.value}`, {
    monthly: props.monthly,
    remain: props.remain
  })
)
const writable = computed(() => status.value === 1 || status.value === 4)

watch(
  () => props.row,
  () => {
    feedback.value = ''
    attachments.value = []
  }
)

async function pick(): Promise<void> {
  if (attachments.value.length >= MAX_ATTACHMENTS)
    return void message.warning(t('listing.dialogs.perfService.tooMany'))
  picking.value = true
  const file = await run(() => listingApi.pickAttachment())
  picking.value = false
  if (file) attachments.value = [...attachments.value, file]
}

async function submit(action: PerfServiceAction): Promise<void> {
  const row = props.row
  if (!row) return
  if (action !== 'cancel' && !feedback.value.trim())
    return void message.warning(t('listing.dialogs.perfService.required'))
  busy.value = true
  const images = attachments.value.map(({ name, url }) => ({ name, url }))
  const done = await run(
    () => listingApi.perfService(row.id, { action, feedback: feedback.value.trim(), images }),
    t('listing.dialogs.perfService.done')
  )
  busy.value = false
  if (done !== undefined) emit('done')
}
</script>

<template>
  <AppDialog
    :show="row !== null"
    :title="t('listing.dialogs.perfService.title')"
    size="lg"
    :mask-closable="false"
    @close="emit('close')"
  >
    <NSpin :show="busy" :description="t('listing.dialogs.perfService.submitting')">
      <div class="service">
        <p class="service__intro">{{ intro }}</p>
        <template v-if="writable">
          <NInput
            v-model:value="feedback"
            type="textarea"
            :placeholder="t('listing.dialogs.perfService.placeholder')"
            :autosize="{ minRows: 5, maxRows: 10 }"
            :maxlength="800"
            show-count
          />
          <div class="service__label">{{ t('listing.dialogs.perfService.attachments') }}</div>
          <div class="service__slots">
            <UploadSlot
              v-for="(file, i) in attachments"
              :key="file.url"
              class="nw-rise"
              :style="{ '--i': i }"
              kind="image"
              :file-name="file.name"
              :preview-url="file.previewUrl"
              @pick="pick"
              @remove="attachments = attachments.filter((a) => a !== file)"
            />
            <UploadSlot
              v-if="attachments.length < MAX_ATTACHMENTS"
              kind="image"
              :loading="picking"
              @pick="pick"
            />
          </div>
          <small class="service__limits">{{ t('listing.dialogs.perfService.limits') }}</small>
        </template>
      </div>
    </NSpin>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton v-if="status === 2" type="warning" :loading="busy" @click="submit('cancel')">{{
          t('listing.dialogs.perfService.cancelQueue')
        }}</NButton>
        <NButton
          v-else-if="status === 4"
          type="primary"
          :loading="busy"
          @click="submit('question')"
          >{{ t('listing.dialogs.perfService.question') }}</NButton
        >
        <NButton v-else type="primary" :loading="busy" @click="submit('apply')">{{
          t('listing.dialogs.perfService.submit')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.service {
  display: grid;
  gap: var(--nw-sp-3);
}

.service__intro {
  margin: 0;
  line-height: 1.7;
  color: var(--nw-text-2);
}

.service__label {
  font-size: var(--nw-fs-sm);
}

.service__slots {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.service__limits {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
