<script setup lang="ts">
/** 联机大厅运营管理配置：两段 JSON 与配置说明，可校验并格式化（components.md §4.3.16）。 */
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NFormItem, NInput, useMessage } from 'naive-ui'
import type { ListingRowView } from '../../../../../shared/dto/listing'
import AppDialog from '../../../components/base/AppDialog.vue'
import { useRequest } from '../../../composables/use-request'
import { listingApi } from '../listing-api'

const props = defineProps<{ row: ListingRowView | null }>()
const emit = defineEmits<{ close: []; done: [] }>()
const { t } = useI18n()
const message = useMessage()
const { run } = useRequest()
const form = reactive({ selfTest: '', obt: '', note: '' })
const busy = ref(false)

watch(
  () => props.row,
  (row) =>
    Object.assign(form, {
      selfTest: row?.lobbyConfig?.selfTest ?? '',
      obt: row?.lobbyConfig?.obt ?? '',
      note: row?.lobbyConfig?.note ?? ''
    })
)

/** 空段落视为未配置；其余必须是 JSON 对象。 */
function parse(text: string): string | null {
  if (!text.trim()) return ''
  try {
    const value: unknown = JSON.parse(text)
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
    return JSON.stringify(value, null, 2)
  } catch {
    return null
  }
}

function format(): boolean {
  const selfTest = parse(form.selfTest)
  const obt = parse(form.obt)
  if (selfTest === null || obt === null) {
    message.error(t('listing.dialogs.lobby.invalidJson'))
    return false
  }
  Object.assign(form, { selfTest, obt })
  return true
}

async function submit(): Promise<void> {
  const row = props.row
  if (!row || !format()) return
  if (!form.note.trim()) return void message.warning(t('listing.dialogs.lobby.noteRequired'))
  busy.value = true
  const done = await run(
    () => listingApi.lobbyConfig(row.id, { ...form, note: form.note.trim() }),
    t('listing.dialogs.lobby.done')
  )
  busy.value = false
  if (done !== undefined) emit('done')
}
</script>

<template>
  <AppDialog
    :show="row !== null"
    :title="t('listing.dialogs.lobby.title')"
    size="lg"
    :mask-closable="false"
    @close="emit('close')"
  >
    <div class="lobby">
      <NFormItem :label="t('listing.dialogs.lobby.selfTest')" :show-feedback="false">
        <NInput v-model:value="form.selfTest" type="textarea" :rows="5" class="lobby__code" />
      </NFormItem>
      <NFormItem :label="t('listing.dialogs.lobby.obt')" :show-feedback="false">
        <NInput v-model:value="form.obt" type="textarea" :rows="5" class="lobby__code" />
      </NFormItem>
      <NFormItem :label="t('listing.dialogs.lobby.note')" required :show-feedback="false">
        <NInput
          v-model:value="form.note"
          type="textarea"
          :rows="3"
          :maxlength="2000"
          :placeholder="t('listing.dialogs.lobby.notePlaceholder')"
        />
      </NFormItem>
    </div>
    <template #action>
      <div class="actions">
        <NButton @click="format">{{ t('listing.dialogs.lobby.format') }}</NButton>
        <NButton type="primary" :loading="busy" @click="submit">{{
          t('listing.dialogs.lobby.submit')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.lobby {
  display: grid;
  gap: var(--nw-sp-3);
}

.lobby__code :deep(textarea) {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
