<script setup lang="ts">
/**
 * 直接推送的进度页（从项目平台页进入，查询参数 project、ids、then）：逐个组件打包上传并保存，
 * 失败的组件可以改在编辑页处理；推送进行中离开页面时先确认，剩下的组件不再推送。
 */
import { isOk } from '@workbench/shared'
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NSpin, NTag } from 'naive-ui'
import { ArrowLeft } from 'lucide-vue-next'
import EmptyState from '../../../../components/base/EmptyState.vue'
import PageHeader from '../../../../components/base/PageHeader.vue'
import PageLayout from '../../../../layouts/PageLayout.vue'
import { useConfirm } from '../../../../composables/use-confirm'
import { useSessionStore } from '../../../../stores/session.store'
import { useDirectPush, type DirectRow, type DirectStep } from '../composables/use-direct-push'
import { editorApi } from '../editor-api'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const confirm = useConfirm()
const session = useSessionStore()

const query = (key: string): string => {
  const value = route.query[key]
  return typeof value === 'string' ? value : ''
}
const projectId = query('project')
const selfTest = query('then') === 'selftest'
const ids = [...new Set(query('ids').split(','))].filter((id) => /^\d{1,32}$/.test(id))
const push = useDirectPush(projectId, selfTest)
const projectName = ref('')

const TAG: Readonly<Record<DirectStep, 'default' | 'info' | 'warning' | 'success' | 'error'>> = {
  waiting: 'default',
  packing: 'info',
  updating: 'warning',
  saving: 'info',
  testing: 'info',
  done: 'success',
  failed: 'error'
}
const busy = (row: DirectRow): boolean =>
  ['packing', 'updating', 'saving', 'testing'].includes(row.step)
const done = computed(() => push.rows.value.filter((r) => r.step === 'done').length)
const failed = computed(() => push.rows.value.filter((r) => r.step === 'failed').length)

const back = (): void =>
  void router.push({ name: 'projectDetail', params: { id: projectId }, query: { tab: 'platform' } })

/** 改在编辑页处理：与“逐个在编辑页确认”相同，进入后打包上传，保存后返回项目。 */
const openEditor = (id: string): void =>
  void router.push({
    name: 'listingEdit',
    params: { id },
    query: { project: projectId, push: '1', ...(selfTest ? { then: 'selftest' } : {}) }
  })

// 切换了账号时直接离开（外壳会换回列表页），剩下的组件不能以新账号推送
const accountId = session.view?.activeId
onBeforeRouteLeave(async () => {
  if (!push.running.value) return true
  const switched = session.view?.activeId !== accountId
  const leave = switched || (await confirm({ content: t('editor.direct.leave') }))
  if (leave) push.cancel()
  return leave
})

onMounted(async () => {
  if (!projectId || ids.length === 0) return
  const draft = await editorApi.projectDraft(projectId)
  if (isOk(draft)) projectName.value = draft.value.name
  await push.start(ids)
})
</script>

<template>
  <PageLayout>
    <PageHeader
      :title="t(selfTest ? 'editor.direct.titleSelfTest' : 'editor.direct.title')"
      :crumbs="[t('nav.groups.works'), t('nav.listing')]"
    >
      <template #meta>
        <span>{{ t('editor.direct.meta', { name: projectName || projectId }) }}</span>
      </template>
      <template #actions>
        <NButton size="small" @click="back">
          <template #icon><ArrowLeft :size="14" /></template>{{ t('editor.direct.back') }}
        </NButton>
      </template>
    </PageHeader>
    <EmptyState v-if="!projectId || ids.length === 0" :title="t('editor.direct.nothing')" />
    <NCard v-else size="small" class="nw-rise">
      <template #header>
        <span v-if="push.running.value">{{ t('editor.direct.running') }}</span>
        <span v-else>{{ t('editor.direct.summary', { done, failed }) }}</span>
      </template>
      <div class="rows">
        <div v-for="row in push.rows.value" :key="row.id" class="row">
          <div class="row__main">
            <div class="row__name">{{ row.name || row.id }}</div>
            <div class="row__id">{{ row.id }}</div>
            <p v-if="row.message" class="row__message">{{ row.message }}</p>
          </div>
          <div class="row__side">
            <NButton
              v-if="row.step === 'failed' && row.editable"
              size="small"
              @click="openEditor(row.id)"
            >
              {{ t('editor.direct.openEditor') }}
            </NButton>
            <NTag size="small" :bordered="false" :type="TAG[row.step]">
              <template v-if="busy(row)" #icon><NSpin :size="12" /></template>
              {{ t(`editor.direct.steps.${row.step}`) }}
            </NTag>
          </div>
        </div>
      </div>
    </NCard>
  </PageLayout>
</template>

<style scoped>
.rows {
  display: grid;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-4);
  padding: var(--nw-sp-3) 0;
  border-top: 1px solid var(--nw-border);
}

.row:first-child {
  border-top: 0;
}

.row__main {
  min-width: 0;
}

.row__name {
  font-weight: 600;
}

.row__id {
  color: var(--nw-text-3);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
}

.row__message {
  margin: var(--nw-sp-1) 0 0;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
  white-space: pre-wrap;
}

.row__side {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--nw-sp-2);
}
</style>
