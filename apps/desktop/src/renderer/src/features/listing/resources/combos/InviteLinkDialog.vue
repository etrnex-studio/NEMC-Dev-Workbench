<script setup lang="ts">
/** 打开网页端复制的合作整合包邀请链接：解析出整合包 ID 与邀请令牌后进入编辑页。 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { NButton, NInput, useMessage } from 'naive-ui'
import AppDialog from '../../../../components/base/AppDialog.vue'

const props = defineProps<{ show: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const router = useRouter()
const message = useMessage()
const link = ref('')

watch(
  () => props.show,
  () => (link.value = '')
)

const PATTERN = /pe_combo\/edit\/([^/?#]+)\?(?:[^#]*&)?inviteToken=([^&#]+)/

function open(): void {
  const match = PATTERN.exec(link.value.trim())
  const id = match?.[1]
  const token = match?.[2]
  if (!id || !token) return void message.warning(t('resources.combo.inviteInvalid'))
  emit('close')
  void router.push({
    name: 'listingComboEdit',
    params: { id: decodeURIComponent(id) },
    query: { inviteToken: decodeURIComponent(token) }
  })
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('resources.combo.inviteTitle')"
    size="sm"
    @close="emit('close')"
  >
    <NInput
      v-model:value="link"
      type="textarea"
      :autosize="{ minRows: 2, maxRows: 4 }"
      :placeholder="t('resources.combo.invitePlaceholder')"
    />
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('resources.common.cancel') }}</NButton>
        <NButton type="primary" @click="open">{{ t('resources.common.confirm') }}</NButton>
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
