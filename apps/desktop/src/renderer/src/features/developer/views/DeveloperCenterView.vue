<script setup lang="ts">
/** 开发者中心：基础等级、月度能力贡献、信用分与协作成员四个标签（account-center.md）。 */
import { isOk } from '@workbench/shared'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAlert, NBadge, NButton, NCard, NTab, NTabs } from 'naive-ui'
import { ExternalLink } from 'lucide-vue-next'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import { useLoader } from '../../../composables/use-request'
import PageLayout from '../../../layouts/PageLayout.vue'
import { useBadgesStore } from '../../../stores/badges.store'
import { useSessionStore } from '../../../stores/session.store'
import ContributionPanel from '../components/ContributionPanel.vue'
import CreditPanel from '../components/CreditPanel.vue'
import LevelPanel from '../components/LevelPanel.vue'
import MembersPanel from '../components/MembersPanel.vue'
import { developerApi } from '../developer-api'
import { tierKey } from '../format'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'

const TABS = ['level', 'contribution', 'credit', 'members'] as const
type Tab = (typeof TABS)[number]

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const badges = useBadgesStore()
const overview = useLoader(() => developerApi.overview())
const status = computed<'loading' | 'ready' | 'failed'>(() => {
  if (!accountKey.value) return 'ready'
  if (overview.loading.value) return 'loading'
  return overview.failed.value ? 'failed' : 'ready'
})
const creditUnread = ref(false)

/** 当前标签记录在查询参数中，便于从其他页面直接跳到某个标签。 */
const tab = computed<Tab>({
  get: () => TABS.find((x) => x === route.query['tab']) ?? 'level',
  set: (value) => void router.replace({ query: { tab: value } })
})
const accountKey = computed(() => session.view?.activeId ?? null)
const data = computed(() => overview.data.value)

const subtitles = computed(() => {
  const o = data.value
  if (!o) return { level: '', contribution: '', credit: '', members: '' }
  return {
    level: o.level.title,
    contribution: t(tierKey(o.contribution.tabTier)),
    credit: t('developer.tabs.creditSub', { n: o.credit.score }),
    members: ''
  }
})

let loadGen = 0
let clearingCredit = false

async function load(): Promise<void> {
  const current = ++loadGen
  overview.reset()
  creditUnread.value = false
  if (!accountKey.value) return
  await overview.load()
  if (current === loadGen) creditUnread.value = data.value?.credit.unread ?? false
}

// 停留在本页期间定时轮询发现新的信用分红点时同步状态
watch(
  () => badges.badges.creditPoint,
  (hasUnread) => {
    if (hasUnread) creditUnread.value = true
  }
)

/** 网页端进入页面就清除信用分红点；这里在用户打开信用分标签时才清除，失败时保留红点。 */
watch([tab, creditUnread], async ([current, unread]) => {
  if (current !== 'credit' || !unread || clearingCredit) return
  clearingCredit = true
  try {
    const result = await developerApi.readCredit()
    if (isOk(result)) {
      creditUnread.value = false
      void badges.refresh()
    }
  } finally {
    clearingCredit = false
  }
})

watch(accountKey, () => void load(), { immediate: true })

function openTutorial(): void {
  const url = data.value?.tutorialUrl
  if (url) void developerApi.openExternal(url)
}
</script>

<template>
  <PageLayout>
    <div class="developer">
      <PageHeader
        :title="t('nav.developer')"
        :crumbs="[t('nav.groups.account'), t('nav.developer')]"
      >
        <template #meta>
          <span>{{ t('developer.meta') }}</span>
        </template>
        <template v-if="data?.tutorialUrl" #actions>
          <NButton secondary @click="openTutorial">
            <template #icon><ExternalLink :size="14" /></template>
            {{ t('developer.tutorial') }}
          </NButton>
        </template>
      </PageHeader>
      <NCard v-if="session.ready && !accountKey">
        <EmptyState
          :title="t('developer.signedOut.title')"
          :description="t('developer.signedOut.desc')"
        >
          <template #action>
            <NButton type="primary" @click="router.push({ name: 'login' })">{{
              t('developer.signedOut.action')
            }}</NButton>
          </template>
        </EmptyState>
      </NCard>
      <AsyncReveal v-else-if="accountKey" :ready="!(overview.loading.value && !data)">
        <template v-if="data">
          <div :key="accountKey" class="developer__body">
            <NAlert v-if="data.demo" type="info" :show-icon="true">{{
              t('developer.demoNotice')
            }}</NAlert>
            <NCard v-if="data.hidden">
              <EmptyState
                :title="t('developer.hidden.title')"
                :description="t('developer.hidden.desc')"
              />
            </NCard>
            <template v-else>
              <NTabs v-model:value="tab" type="line" class="developer__tabs">
                <NTab v-for="name in TABS" :key="name" :name="name">
                  <span class="tab-label">
                    <NBadge :show="name === 'credit' && creditUnread" dot :offset="[6, 2]">
                      <span class="tab-label__title">{{ t(`developer.tabs.${name}`) }}</span>
                    </NBadge>
                    <small v-if="name !== 'members'" class="tab-label__sub">{{
                      subtitles[name]
                    }}</small>
                  </span>
                </NTab>
              </NTabs>
              <Transition name="nw-page" mode="out-in">
                <LevelPanel v-if="tab === 'level'" key="level" :level="data.level" />
                <ContributionPanel
                  v-else-if="tab === 'contribution'"
                  key="contribution"
                  :contribution="data.contribution"
                  :nickname="data.nickname"
                />
                <CreditPanel
                  v-else-if="tab === 'credit'"
                  key="credit"
                  :score="data.credit.score"
                  :appeal-url="data.appealUrl"
                />
                <MembersPanel v-else key="members" />
              </Transition>
            </template>
          </div>
        </template>
        <NCard v-else-if="status === 'failed'">
          <EmptyState
            :title="t('developer.failed.title')"
            :description="t('developer.failed.desc')"
          >
            <template #action>
              <NButton @click="load">{{ t('developer.failed.retry') }}</NButton>
            </template>
          </EmptyState>
        </NCard>
        <NCard v-else-if="status === 'ready'">
          <EmptyState
            :title="t('developer.signedOut.title')"
            :description="t('developer.signedOut.desc')"
          >
            <template #action>
              <NButton type="primary" @click="router.push({ name: 'login' })">{{
                t('developer.signedOut.action')
              }}</NButton>
            </template>
          </EmptyState>
        </NCard>
        <div v-else class="developer__placeholder" />
      </AsyncReveal>
    </div>
  </PageLayout>
</template>

<style scoped>
.developer,
.developer__body {
  display: grid;
  gap: var(--nw-sp-4);
}

.tab-label {
  display: grid;
  justify-items: center;
  gap: 1px;
  padding: 2px var(--nw-sp-2);
}

.tab-label__title {
  font-size: var(--nw-fs);
}

.tab-label__sub {
  min-height: 1.4em;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
  transition: color var(--nw-dur) var(--nw-ease);
}

.developer__tabs :deep(.n-tabs-tab--active) .tab-label__sub {
  color: var(--nw-primary-hover);
}

.developer__placeholder {
  height: 320px;
}
</style>
