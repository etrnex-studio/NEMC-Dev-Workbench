<script setup lang="ts">
/** 成员权限设置：3 项基础权限与条件显示的 3 项细分权限（account-center.md §8.4）。 */
import { useI18n } from 'vue-i18n'
import { NAvatar, NButton, NForm, NFormItem, NRadio, NRadioGroup } from 'naive-ui'
import type { MemberConfigView, MemberView } from '../../../../../shared/dto/developer'
import AppDialog from '../../../components/base/AppDialog.vue'
import { usePermissionForm, type PermissionForm } from '../composables/use-permission-form'

const props = defineProps<{
  member: MemberView | null
  members: readonly MemberView[]
  config: MemberConfigView
}>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const { form, changed, showDetail, saving, update, save } = usePermissionForm(props, () =>
  emit('close')
)

const BASIC: readonly (keyof PermissionForm)[] = ['core', 'beta', 'developer']
const DETAIL: readonly (keyof PermissionForm)[] = ['develop', 'online', 'download']
</script>

<template>
  <AppDialog
    :show="member !== null"
    :title="t('developer.members.permission.title')"
    size="lg"
    :mask-closable="false"
    @close="emit('close')"
  >
    <div v-if="member" class="perm">
      <div class="perm__member">
        <NAvatar
          v-if="member.avatarUrl"
          :size="40"
          round
          :src="member.avatarUrl"
          object-fit="cover"
        />
        <NAvatar v-else :size="40" round>{{ member.nickname.slice(0, 1) }}</NAvatar>
        <b>{{ member.nickname }}</b>
      </div>
      <NForm label-placement="left" :label-width="260" :show-feedback="false" class="perm__form">
        <template v-for="field in BASIC" :key="field">
          <NFormItem :label="t(`developer.members.permission.${field}`)">
            <NRadioGroup :value="form[field]" @update:value="(v: boolean) => update(field, v)">
              <NRadio :value="true">{{ t('developer.members.yes') }}</NRadio>
              <NRadio :value="false">{{ t('developer.members.no') }}</NRadio>
            </NRadioGroup>
          </NFormItem>
        </template>
        <Transition name="nw-fade">
          <div v-if="showDetail" class="perm__detail">
            <NFormItem
              v-for="field in DETAIL"
              :key="field"
              :label="t(`developer.members.permission.${field}`)"
            >
              <NRadioGroup :value="form[field]" @update:value="(v: boolean) => update(field, v)">
                <NRadio :value="true">{{ t('developer.members.yes') }}</NRadio>
                <NRadio :value="false">{{ t('developer.members.no') }}</NRadio>
              </NRadioGroup>
            </NFormItem>
          </div>
        </Transition>
      </NForm>
    </div>
    <template #action>
      <div class="perm__actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="changed.length === 0" :loading="saving" @click="save">{{
          t('developer.members.permission.save')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.perm {
  display: grid;
  gap: var(--nw-sp-4);
}

.perm__member {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
  font-size: var(--nw-fs-md);
}

.perm__form,
.perm__detail {
  display: grid;
  gap: var(--nw-sp-3);
}

.perm__detail {
  padding-top: var(--nw-sp-3);
  border-top: 1px solid var(--nw-border);
}

.perm__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
