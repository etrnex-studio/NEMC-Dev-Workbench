<script setup lang="ts">
/**
 * 账号信息：对应网页端“个人信息”，只展示不涉及人身信息的行。
 * 新等级体系开启时与网页端一样隐藏官方认证等级、等级、积分与每月最大上传数量。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NAvatar, NDescriptions, NDescriptionsItem, NSpin } from 'naive-ui'
import { isOk } from '@workbench/shared'
import type { AccountProfileView, AccountView } from '../../../../../shared/dto/accounts'
import AppDialog from '../../../components/base/AppDialog.vue'
import { accountsApi } from '../accounts-api'

const props = defineProps<{ account: AccountView | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const profile = ref<AccountProfileView | null>(null)
const loading = ref(false)
const failed = ref(false)

const p = computed(() => profile.value)
const developer = computed(() => p.value?.role === 'developer')
const legacyLevel = computed(() => developer.value && !p.value?.newLevelSystem)
const money = (n: number) => t('accounts.info.money', { n })

watch(
  () => props.account,
  async (account) => {
    profile.value = null
    failed.value = false
    if (!account) return
    loading.value = true
    const result = await accountsApi.profile(account.id)
    loading.value = false
    if (isOk(result)) profile.value = result.value
    else failed.value = true
  }
)
</script>

<template>
  <AppDialog
    :show="account !== null"
    :title="t('accounts.info.title')"
    size="md"
    @close="emit('close')"
  >
    <NSpin :show="loading">
      <NAlert v-if="failed" type="error" :bordered="false">{{ t('accounts.info.failed') }}</NAlert>
      <Transition name="nw-fade">
        <div v-if="p" class="info">
          <div class="info__head">
            <NAvatar v-if="p.avatarUrl" :size="56" :src="p.avatarUrl" object-fit="cover" />
            <NAvatar v-else :size="56">{{ p.nickname.slice(0, 1) }}</NAvatar>
            <div class="info__name">
              <b>{{ p.nickname }}</b>
              <span>{{ t(`accounts.info.roles.${p.role}`) }}</span>
              <span
                v-if="p.avatarReview === 'reviewing' || p.avatarReview === 'refused'"
                class="info__review"
                >{{ t(`accounts.info.review.${p.avatarReview}`) }}</span
              >
            </div>
          </div>
          <NDescriptions :column="1" label-placement="left" size="small" class="info__list">
            <NDescriptionsItem :label="t('accounts.info.player')">{{
              p.playerNickname || t('accounts.info.none')
            }}</NDescriptionsItem>
            <NDescriptionsItem
              v-if="developer && p.developerLevel"
              :label="t('accounts.info.developerLevel')"
              >{{ p.developerLevel }}</NDescriptionsItem
            >
            <template v-if="legacyLevel">
              <NDescriptionsItem v-if="p.officialAuthority" :label="t('accounts.info.official')">{{
                p.officialAuthority
              }}</NDescriptionsItem>
              <NDescriptionsItem v-if="!p.official" :label="t('accounts.info.level')">{{
                p.level
              }}</NDescriptionsItem>
              <NDescriptionsItem :label="t('accounts.info.exp')">{{ p.exp }}</NDescriptionsItem>
            </template>
            <NDescriptionsItem v-if="developer" :label="t('accounts.info.onsale')">{{
              p.onsaleItemCount
            }}</NDescriptionsItem>
            <NDescriptionsItem v-if="legacyLevel" :label="t('accounts.info.uploadMax')">{{
              p.uploadMax
            }}</NDescriptionsItem>
            <NDescriptionsItem v-if="developer" :label="t('accounts.info.deposit')">{{
              money(p.deposit)
            }}</NDescriptionsItem>
            <NDescriptionsItem :label="t('accounts.info.income')">{{
              money(p.income)
            }}</NDescriptionsItem>
            <NDescriptionsItem :label="t('accounts.info.unextracted')">{{
              money(p.unextractedIncome)
            }}</NDescriptionsItem>
            <NDescriptionsItem v-if="developer" :label="t('accounts.info.authorInfo')">
              <p class="info__text">{{ p.authorInfo || t('accounts.info.none') }}</p>
            </NDescriptionsItem>
          </NDescriptions>
          <p class="info__privacy">{{ t('accounts.info.privacy') }}</p>
        </div>
      </Transition>
      <div v-if="loading && !p" class="info__placeholder" />
    </NSpin>
  </AppDialog>
</template>

<style scoped>
.info {
  display: grid;
  gap: var(--nw-sp-4);
}

.info__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-4);
}

.info__name {
  display: grid;
  gap: 2px;
}

.info__name b {
  font-size: var(--nw-fs-lg);
}

.info__name span {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.info__name .info__review {
  color: var(--nw-warning);
}

.info__list :deep(.n-descriptions-table-header) {
  width: 140px;
  color: var(--nw-text-3);
}

.info__text {
  margin: 0;
  white-space: pre-wrap;
}

.info__privacy {
  margin: 0;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.info__placeholder {
  height: 240px;
}
</style>
