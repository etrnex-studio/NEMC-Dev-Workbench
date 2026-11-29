<script setup lang="ts">
/** 收益管理：收益查看（模组、联机大厅商品、广告，手机版）与收益结算（中国版）；记住上次停留的标签。 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NTab, NTabs } from 'naive-ui'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import { useLoader } from '../../../composables/use-request'
import PageLayout from '../../../layouts/PageLayout.vue'
import { useSessionStore } from '../../../stores/session.store'
import type { IncomeItemRow } from '../../../../../shared/dto/income'
import { incomeApi } from '../income-api'
import AdvIncomeTable from '../overview/AdvIncomeTable.vue'
import ItemIncomeTable from '../overview/ItemIncomeTable.vue'
import SettlementPanel from '../settlement/SettlementPanel.vue'
import IncomeStatistics from '../statistics/IncomeStatistics.vue'
import type { OrderTarget } from '../statistics/use-income-orders'

const TABS = ['view', 'settle'] as const
const KINDS = ['pe', 'lobby', 'adv'] as const
type Tab = (typeof TABS)[number]
type Kind = (typeof KINDS)[number]

const { t } = useI18n()
const router = useRouter()
const session = useSessionStore()
const state = useLoader(() => incomeApi.session())
const accountKey = computed(() => session.view?.activeId ?? null)

// 与网页端一样只在本次会话内记住标签；存储不可用时退回默认标签
const STORE_KEY = 'nw.income.tabs'
function restore(): { tab: Tab; kind: Kind } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? '{}') as Record<string, unknown>
    return {
      tab: TABS.find((x) => x === saved['tab']) ?? 'view',
      kind: KINDS.find((x) => x === saved['kind']) ?? 'pe'
    }
  } catch {
    return { tab: 'view', kind: 'pe' }
  }
}
const saved = restore()
const tab = ref<Tab>(saved.tab)
const kind = ref<Kind>(saved.kind)
const target = ref<OrderTarget | null>(null)

watch([tab, kind], ([tabValue, kindValue]) => {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify({ tab: tabValue, kind: kindValue }))
  } catch {
    // 存储不可用时只是不记住标签
  }
})

function viewIncome(row: IncomeItemRow): void {
  if (kind.value === 'adv') return
  target.value = { kind: kind.value, itemId: row.itemId, itemName: row.itemName }
}

watch(
  accountKey,
  (key) => {
    target.value = null
    state.reset()
    if (key) void state.load()
  },
  { immediate: true }
)
</script>

<template>
  <PageLayout>
    <div class="income">
      <PageHeader :title="t('nav.income')" :crumbs="[t('nav.groups.data'), t('nav.income')]">
        <template #meta>
          <span>{{ t('income.meta') }}</span>
        </template>
      </PageHeader>
      <template v-if="accountKey && state.data.value?.signedIn">
        <NAlert v-if="state.data.value.demo" type="info" :show-icon="true">{{
          t('income.demoNotice')
        }}</NAlert>
        <NTabs v-model:value="tab" type="line">
          <NTab v-for="name in TABS" :key="name" :name="name">
            {{ t(`income.tabs.${name}`) }}
            <span class="income__scope">{{ t(`income.scope.${name}`) }}</span>
          </NTab>
        </NTabs>
        <Transition name="nw-page" mode="out-in">
          <SettlementPanel v-if="tab === 'settle'" :key="`settle-${accountKey}`" />
          <IncomeStatistics
            v-else-if="target"
            :key="`stats-${target.kind}-${target.itemId}`"
            :target="target"
            @back="target = null"
          />
          <div v-else :key="`view-${accountKey}`" class="income__view">
            <NTabs v-model:value="kind" type="segment" class="income__kinds">
              <NTab v-for="name in KINDS" :key="name" :name="name">{{
                t(`income.kinds.${name}`)
              }}</NTab>
            </NTabs>
            <Transition name="nw-page" mode="out-in">
              <AdvIncomeTable v-if="kind === 'adv'" key="adv" />
              <ItemIncomeTable v-else :key="kind" :kind="kind" @view="viewIncome" />
            </Transition>
          </div>
        </Transition>
      </template>
      <NCard v-else-if="session.ready && !accountKey">
        <EmptyState :title="t('income.signedOut.title')" :description="t('income.signedOut.desc')">
          <template #action>
            <NButton type="primary" @click="router.push({ name: 'login' })">{{
              t('income.signedOut.action')
            }}</NButton>
          </template>
        </EmptyState>
      </NCard>
    </div>
  </PageLayout>
</template>

<style scoped>
.income {
  display: grid;
  gap: var(--nw-sp-4);
}

.income__scope {
  margin-left: var(--nw-sp-1);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.income__view {
  display: grid;
  gap: var(--nw-sp-3);
}

.income__kinds {
  max-width: 420px;
}
</style>
