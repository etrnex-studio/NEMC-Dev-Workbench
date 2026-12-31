<script setup lang="ts">
/**
 * 手机版组件的新建与编辑（网页端 pe/edit/:id）：can_sync_pc 为真时用新版分区表单，否则用旧版，演示账号可切换。
 * 从项目页进入时（查询参数 project、push、then）预填项目信息并由项目打包上传资源包。
 */
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NSpin } from 'naive-ui'
import type { EditorContextView, EditorItemView } from '../../../../../../shared/dto/editor'
import type { PlatformDraftView } from '../../../../../../shared/dto/projects'
import EmptyState from '../../../../components/base/EmptyState.vue'
import { useRequest } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import EditorPage from '../components/EditorPage.vue'
import { editorApi } from '../editor-api'
import {
  emptyForm,
  formFromItem,
  type EditorEnv,
  type EditorForm,
  type Variant
} from '../../../../../../shared/editor'
import { prefillFromProject, type ProjectLink } from '../model/project-link'

const { t } = useI18n()
const route = useRoute()
const { run } = useRequest()

const loading = ref(false)
const failed = ref(false)
const loaded = shallowRef<{
  ctx: EditorContextView
  item: EditorItemView | null
  draft: PlatformDraftView | null
} | null>(null)
const variant = ref<Variant | null>(null)
const page = shallowRef<{
  env: EditorEnv
  form: EditorForm
  link: ProjectLink | null
  key: string
} | null>(null)
const id = computed(() => String(route.params['id'] ?? 'new'))
const query = (key: string): string | null => {
  const value = route.query[key]
  return typeof value === 'string' && value ? value : null
}

function linkOf(draft: PlatformDraftView | null): ProjectLink | null {
  const projectId = query('project')
  if (!projectId || !draft) return null
  const queue = (query('queue') ?? '').split(',').filter(Boolean)
  return {
    projectId,
    name: draft.name,
    coverUrl: draft.coverUrl,
    autoPack: query('push') === '1',
    selfTestAfterSave: query('then') === 'selftest',
    queue: queue.filter((x) => /^\d{1,32}$/.test(x)),
    total: Math.max(Number(query('total')) || 1, queue.length + 1)
  }
}

function build(): void {
  const data = loaded.value
  if (!data) return
  const chosen = variant.value ?? (data.ctx.user.canSyncPc ? 'new' : 'legacy')
  const env: EditorEnv = { ctx: data.ctx, item: data.item, variant: chosen, now: Date.now() }
  const form = data.item ? formFromItem(data.item, env) : emptyForm(env)
  if (!data.item && data.draft) prefillFromProject(form, data.draft, env)
  page.value = { env, form, link: linkOf(data.draft), key: `${id.value}-${chosen}-${Date.now()}` }
}

async function load(): Promise<void> {
  loading.value = true
  failed.value = false
  page.value = null
  const projectId = query('project')
  const [ctx, item, draft] = await Promise.all([
    run(() => editorApi.context()),
    id.value === 'new' ? Promise.resolve(null) : run(() => editorApi.item(id.value)),
    projectId ? run(() => editorApi.projectDraft(projectId)) : Promise.resolve(null)
  ])
  loading.value = false
  if (!ctx || item === undefined) return void (failed.value = true)
  loaded.value = { ctx, item, draft: draft ?? null }
  build()
}

function switchVariant(next: Variant): void {
  variant.value = next
  build()
}

watch(
  () => [id.value, route.query['project']],
  () => void load(),
  { immediate: true }
)
</script>

<template>
  <PageLayout fill>
    <NSpin :show="loading" class="spin">
      <Transition name="nw-page" mode="out-in">
        <EditorPage
          v-if="page"
          :key="page.key"
          :env="page.env"
          :initial="page.form"
          :link="page.link"
          @variant="switchVariant"
        />
        <EmptyState v-else-if="failed" :title="t('editor.page.loadFailed')">
          <template #action>
            <NButton size="small" @click="load">{{ t('editor.page.retry') }}</NButton>
          </template>
        </EmptyState>
        <div v-else class="placeholder" />
      </Transition>
    </NSpin>
  </PageLayout>
</template>

<style scoped>
.spin {
  min-height: 320px;
  height: 100%;
}

.spin :deep(.n-spin-content) {
  height: 100%;
}

.placeholder {
  min-height: 320px;
}
</style>
