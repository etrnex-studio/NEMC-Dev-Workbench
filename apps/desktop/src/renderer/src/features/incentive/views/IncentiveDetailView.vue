<script setup lang="ts">
/** 激励活动详情：活动信息与时间节点、介绍、说明、公示、模组提交与报名按钮。 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NSpin, NTag } from 'naive-ui'
import { ArrowLeft } from 'lucide-vue-next'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import { useLoader, useRequest } from '../../../composables/use-request'
import PageLayout from '../../../layouts/PageLayout.vue'
import ActivityInfo from '../detail/ActivityInfo.vue'
import { activityStatus, signUpState, type ActivityStatus } from '../detail/detail-rules'
import SignUpButton from '../detail/SignUpButton.vue'
import SubmitItems from '../detail/SubmitItems.vue'
import { incentiveApi } from '../incentive-api'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { run } = useRequest()
const id = computed(() => String(route.params['id'] ?? ''))
const detail = useLoader(() => incentiveApi.activity(id.value))
const failed = ref(false)
const signing = ref(false)

const activity = computed(() => detail.data.value)
const now = ref(Date.now())
const status = computed(() => (activity.value ? activityStatus(activity.value, now.value) : null))
const signUp = computed(() => (activity.value ? signUpState(activity.value, now.value) : 'hidden'))

const STATUS_TYPE: Readonly<Record<ActivityStatus, 'default' | 'success' | 'warning' | 'info'>> = {
  ended: 'default',
  signUpOpen: 'success',
  publicity: 'warning',
  autoJoined: 'info',
  joined: 'info'
}

/** 有内容才显示的文字段落。 */
const sections = computed(() => {
  const a = activity.value
  if (!a) return []
  return [
    { key: 'introduce', text: a.introduce, always: true },
    { key: 'introduceEx', text: a.introduceEx, always: false },
    { key: 'notice', text: a.notice, always: false }
  ].filter((s) => s.always || s.text)
})

async function load(): Promise<void> {
  now.value = Date.now()
  failed.value = !(await detail.load())
}

async function doSignUp(): Promise<void> {
  signing.value = true
  try {
    const done = await run(() => incentiveApi.signUp(id.value), t('incentive.signUp.success'))
    if (done !== undefined) await load()
  } finally {
    signing.value = false
  }
}

const back = (): void => void router.push({ name: 'incentive' })

watch(id, load, { immediate: true })
</script>

<template>
  <PageLayout>
    <div class="detail">
      <PageHeader
        :title="activity?.name ?? t('nav.incentive')"
        :crumbs="[t('nav.groups.data'), t('nav.incentive'), t('incentive.tabs.center')]"
      >
        <template v-if="status" #meta>
          <NTag size="small" :bordered="false" :type="STATUS_TYPE[status]">{{
            t(`incentive.status.${status}`)
          }}</NTag>
        </template>
        <template #actions>
          <NButton @click="back">
            <template #icon><ArrowLeft :size="16" /></template>
            {{ t('incentive.detail.back') }}
          </NButton>
        </template>
      </PageHeader>
      <NCard v-if="failed && !activity">
        <EmptyState :title="t('incentive.detail.notFound')">
          <template #action>
            <NButton @click="load">{{ t('incentive.retry') }}</NButton>
          </template>
        </EmptyState>
      </NCard>
      <AsyncReveal v-else :ready="activity !== null">
        <NSpin :show="detail.loading.value">
          <div v-if="activity" class="detail__body">
            <ActivityInfo :activity="activity" :status="status" />
            <NCard
              v-for="(s, i) in sections"
              :key="s.key"
              :title="t(`incentive.detail.${s.key}`)"
              size="small"
              class="nw-rise"
              :style="{ '--i': i + 1 }"
            >
              <p class="detail__text">{{ s.text || t('incentive.detail.none') }}</p>
            </NCard>
            <NCard
              v-if="activity.needSubmitItem"
              :title="t('incentive.detail.submit')"
              size="small"
              class="nw-rise"
              :style="{ '--i': sections.length + 1 }"
            >
              <template v-if="activity.submitTips">
                <b class="detail__sub">{{ t('incentive.detail.submitTips') }}</b>
                <p class="detail__text">{{ activity.submitTips }}</p>
                <SubmitItems
                  v-if="signUp === 'joined'"
                  :key="activity.id"
                  :activity-id="activity.id"
                  :submitted="activity.submitted"
                  :max="activity.submitMax"
                  class="detail__items"
                  @refresh="load"
                />
              </template>
            </NCard>
            <div v-if="activity.needsSignUp && signUp !== 'hidden'" class="detail__bar">
              <SignUpButton
                :state="signUp"
                :sign-up-begin-at="activity.signUpBeginAt"
                :loading="signing"
                @sign-up="doSignUp"
              />
            </div>
          </div>
        </NSpin>
      </AsyncReveal>
    </div>
  </PageLayout>
</template>

<style scoped>
.detail,
.detail__body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-4);
}

.detail__text {
  margin: 0;
  white-space: pre-wrap;
  color: var(--nw-text-2);
}

.detail__sub {
  display: block;
  margin-bottom: var(--nw-sp-1);
}

.detail__items {
  margin-top: var(--nw-sp-4);
}

.detail__bar {
  display: flex;
  justify-content: center;
  padding: var(--nw-sp-2) 0;
}
</style>
