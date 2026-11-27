<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NFormItem, NInput } from 'naive-ui'
import { ACCOUNT_ALIAS_MAX_LENGTH, type AccountView } from '../../../../../shared/dto/accounts'
import AppDialog from '../../../components/base/AppDialog.vue'

const props = defineProps<{ account: AccountView | null }>()
const emit = defineEmits<{ close: []; save: [alias: string] }>()
const { t } = useI18n()
const alias = ref('')

watch(
  () => props.account,
  (account) => (alias.value = account?.alias ?? '')
)
</script>

<template>
  <AppDialog
    :show="account !== null"
    :title="t('accounts.rename.title')"
    size="sm"
    @close="emit('close')"
  >
    <NFormItem :label="t('accounts.rename.label')" :feedback="t('accounts.rename.help')">
      <NInput
        v-model:value="alias"
        :placeholder="account?.nickname ?? ''"
        :maxlength="ACCOUNT_ALIAS_MAX_LENGTH"
        clearable
        @keyup.enter="emit('save', alias)"
      />
    </NFormItem>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" @click="emit('save', alias)">{{
          t('accounts.rename.save')
        }}</NButton>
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
