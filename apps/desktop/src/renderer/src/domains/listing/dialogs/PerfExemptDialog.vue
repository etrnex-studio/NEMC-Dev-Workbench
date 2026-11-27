<script setup lang="ts">
/** 申请单次性能免审：填写情况说明，二次确认后提交（components.md §4.3.14）。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, useMessage } from 'naive-ui'
import type { ListingRowView } from '../../../../../shared/dto/listing'
import AppDialog from '../../../components/base/AppDialog.vue'
import { useRequest } from '../../../composables/use-request'
import { listingApi } from '../listing-api'
import { useConfirm } from '../../../composables/use-confirm'

const props = defineProps<{ row: ListingRowView | null }>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t } = useI18n()
const message = useMessage()
const confirm = useConfirm()
const { run } = useRequest()
const reason = ref('')
const busy = ref(false)

watch(
  () => props.row,
  () => (reason.value = '')
)

async function submit(): Promise<void> {
  const row = props.row
  const text = reason.value.trim()
  if (!row) return
  if (!text) return void message.warning(t('listing.dialogs.perfExempt.required'))
  if (!(await confirm({ content: t('listing.dialogs.perfExempt.confirm', { name: row.name }) })))
    return
  busy.value = true
  const done = await run(
    () => listingApi.perfExempt(row.id, text),
    t('listing.dialogs.perfExempt.done')
  )
  busy.value = false
  if (done !== undefined) emit('done')
}
</script>

<template>
  <AppDialog
    :show="row !== null"
    :title="t('listing.dialogs.perfExempt.title')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <div class="exempt">
      <p>{{ t('listing.dialogs.perfExempt.lead') }}</p>
      <NInput
        v-model:value="reason"
        type="textarea"
        :placeholder="t('listing.dialogs.perfExempt.placeholder')"
        :autosize="{ minRows: 7, maxRows: 12 }"
        :maxlength="500"
        show-count
      />
    </div>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="busy" @click="submit">{{
          t('listing.dialogs.perfExempt.submit')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.exempt {
  display: grid;
  gap: var(--nw-sp-2);
}

.exempt p {
  margin: 0;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
