<script setup lang="ts">
/** 活跃激励专区：激励活动中心、激励历史、作品推广券与权益中心四个标签；标签记录在查询参数中。 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NTab, NTabs } from 'naive-ui'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import { useLoader } from '../../../composables/use-request'
import PageLayout from '../../../layouts/PageLayout.vue'
import { useSessionStore } from '../../../stores/session.store'
import ActivityCenter from '../center/ActivityCenter.vue'
import AgreementDialog from '../components/AgreementDialog.vue'
import CouponsPanel from '../coupons/CouponsPanel.vue'
import IncentiveHistory from '../history/IncentiveHistory.vue'
import { incentiveApi } from '../incentive-api'

const TABS = ['center', 'history', 'coupons', 'rights'] as const
type Tab = (typeof TABS)[number]

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const overview = useLoader(() => incentiveApi.overview())
const accountKey = computed(() => session.view?.activeId ?? null)

const tab = computed<Tab>({
  get: () => TABS.find((x) => x === route.query['tab']) ?? 'center',
  set: (value) => void router.replace({ query: value === 'center' ? {} : { tab: value } })
})

// 与网页端一致：需要同意激励计划协议时，进入活动中心或激励历史就弹出；同意后只在本页记住
const agreed = ref(false)
const agreementOpen = ref(false)
const pendingActivity = ref<string | null>(null)
const needsAgreement = computed(
  () => Boolean(overview.data.value?.agreementRequired) && !agreed.value
)

function promptAgreement(): void {
  if (needsAgreement.value && (tab.value === 'center' || tab.value === 'history')) {
    agreementOpen.value = true
  }
}

function openActivity(id: string): void {
  if (needsAgreement.value) {
    pendingActivity.value = id
    agreementOpen.value = true
    return
  }
  void router.push({ name: 'incentiveDetail', params: { id } })
}

function onAgreement(agree: boolean): void {
  agreementOpen.value = false
  if (agree) agreed.value = true
  const id = pendingActivity.value
  pendingActivity.value = null
  if (agree && id) openActivity(id)
}

const loaded = ref(false)
const failed = ref(false)

async function load(): Promise<void> {
  agreed.value = false
  overview.reset()
  if (!accountKey.value) {
    failed.value = false
    loaded.value = false
    return
  }
  failed.value = !(await overview.load())
  loaded.value = true
  if (!failed.value) promptAgreement()
}

watch(accountKey, load, { immediate: true })
watch(tab, promptAgreement)
</script>

<template>
  <PageLayout>
    <div class="incentive">
      <PageHeader :title="t('nav.incentive')" :crumbs="[t('nav.groups.data'), t('nav.incentive')]">
        <template #meta>
          <span>{{ t('incentive.meta') }}</span>
        </template>
      </PageHeader>
      <template v-if="accountKey && overview.data.value">
        <NAlert v-if="overview.data.value.demo" type="info" :show-icon="true">{{
          t('incentive.demoNotice')
        }}</NAlert>
        <NTabs v-model:value="tab" type="line">
          <NTab v-for="name in TABS" :key="name" :name="name" :tab="t(`incentive.tabs.${name}`)" />
        </NTabs>
        <Transition name="nw-page" mode="out-in">
          <ActivityCenter
            v-if="tab === 'center'"
            :key="`center-${accountKey}`"
            :overview="overview.data.value"
            @open="openActivity"
            @history="tab = 'history'"
          />
          <IncentiveHistory
            v-else-if="tab === 'history'"
            :key="`history-${accountKey}`"
            :month-fund="overview.data.value.monthFund"
          />
          <CouponsPanel v-else-if="tab === 'coupons'" :key="`coupons-${accountKey}`" />
          <NCard v-else key="rights">
            <EmptyState
              :title="t('incentive.rights.title')"
              :description="t('incentive.rights.desc')"
            />
          </NCard>
        </Transition>
      </template>
      <NCard v-else-if="accountKey && failed">
        <EmptyState :title="t('incentive.failed')">
          <template #action>
            <NButton @click="load">{{ t('incentive.retry') }}</NButton>
          </template>
        </EmptyState>
      </NCard>
      <NCard v-else-if="(session.ready && !accountKey) || (accountKey && loaded)">
        <EmptyState
          :title="t('incentive.signedOut.title')"
          :description="t('incentive.signedOut.desc')"
        >
          <template #action>
            <NButton type="primary" @click="router.push({ name: 'login' })">{{
              t('incentive.signedOut.action')
            }}</NButton>
          </template>
        </EmptyState>
      </NCard>
    </div>
    <AgreementDialog :show="agreementOpen" @done="onAgreement" />
  </PageLayout>
</template>

<style scoped>
.incentive {
  display: grid;
  gap: var(--nw-sp-4);
}
</style>
