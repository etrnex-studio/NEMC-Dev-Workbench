<script setup lang="ts">
/**
 * 平台标签页：关联的组件（每个组件的操作与上架管理相同，由 domains/listing 提供）；“更新”——推送到平台、推送并自测
 * （逐个在编辑页确认或直接推送）与按组件使用 UUID；“操作”——机审自测、免机审自测、全部提审（逐个校验状态）。
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NDropdown, NSwitch } from 'naive-ui'
import { ChevronDown, FlaskConical, Send, ShieldCheck, Upload } from 'lucide-vue-next'
import type { ProjectDetail } from '../../../../../../../shared/dto/projects'
import { useRequest } from '../../../../../composables/use-request'
import ListingDialogs from '../../../../../domains/listing/actions/ListingDialogs.vue'
import { useComponentRows } from '../../../../../domains/listing/actions/use-component-rows'
import { useListingActions } from '../../../../../domains/listing/actions/use-listing-actions'
import { useComponentStates } from '../../../composables/use-component-states'
import {
  usePlatformBatch,
  type BatchAction,
  type PushKind
} from '../../../composables/use-platform-batch'
import { projectsApi } from '../../../projects-api'
import BindingsCard from '../BindingsCard.vue'
import BatchDialog from './BatchDialog.vue'
import PushDialog, { type PushTarget } from './PushDialog.vue'

const props = defineProps<{ project: ProjectDetail; busy: boolean }>()
const emit = defineEmits<{
  bind: []
  unbind: [componentId: string]
  changed: [detail: ProjectDetail]
}>()
const { t } = useI18n()
const router = useRouter()
const { run } = useRequest()
const { states, refresh } = useComponentStates(computed(() => props.project.bindings))
const listing = useComponentRows(computed(() => props.project.bindings.map((b) => b.componentId)))
// 操作完成后状态与行一起刷新
function refreshAll(): void {
  listing.refresh()
  void refresh()
}
const actions = useListingActions({
  context: listing.context,
  refresh: refreshAll,
  refreshContext: listing.refreshContext
})
const batch = usePlatformBatch()
const action = ref<BatchAction | null>(null)
const pushMode = ref<{ kind: PushKind; direct: boolean } | null>(null)
const saving = ref(false)
const empty = computed(() => props.project.bindings.length === 0)

const PUSHES: readonly { kind: PushKind; icon: typeof Send; primary: boolean }[] = [
  { kind: 'push', icon: Upload, primary: true },
  { kind: 'pushSelfTest', icon: FlaskConical, primary: false }
]
const pushOptions = computed(() => [
  { key: 'editor', label: t('projects.platform.update.viaEditor') },
  { key: 'direct', label: t('projects.platform.update.direct') }
])

const ACTIONS: readonly { key: BatchAction; icon: typeof Send }[] = [
  { key: 'selfTest', icon: FlaskConical },
  { key: 'selfTestNoCheck', icon: ShieldCheck },
  { key: 'applyReview', icon: Send }
]

async function toggleUuids(enabled: boolean): Promise<void> {
  saving.value = true
  try {
    const next = await run(() => projectsApi.setUuidPerComponent(props.project.id, enabled))
    if (next) emit('changed', next)
  } finally {
    saving.value = false
  }
}

/** 先记下各组件第一次推送的 UUID 方式；全部成功后返回最新的详情，任一失败时为 null。 */
async function saveUuidModes(targets: readonly PushTarget[]): Promise<boolean> {
  saving.value = true
  try {
    for (const target of targets) {
      if (!target.uuids) continue
      const mode = target.uuids
      const next = await run(() =>
        projectsApi.setBindingUuids(props.project.id, target.componentId, mode)
      )
      if (!next) return false
      emit('changed', next)
    }
    return true
  } finally {
    saving.value = false
  }
}

/**
 * 逐个在编辑页确认：由编辑页打包上传并等待确认保存，保存后自动打开下一个；
 * 直接推送：到推送进度页逐个打包上传并保存，不打开编辑页。
 */
async function push(targets: PushTarget[]): Promise<void> {
  const mode = pushMode.value
  const [first, ...rest] = targets
  if (!mode || !first || !(await saveUuidModes(targets))) return
  pushMode.value = null
  const kind = mode.kind
  if (mode.direct) {
    const ids = targets.map((target) => target.componentId).join(',')
    const then = kind === 'pushSelfTest' ? { then: 'selftest' } : {}
    return void router.push({
      name: 'listingPush',
      query: { project: props.project.id, ids, ...then }
    })
  }
  const query = {
    project: props.project.id,
    push: '1',
    ...(kind === 'pushSelfTest' ? { then: 'selftest' } : {}),
    ...(rest.length
      ? { queue: rest.map((t) => t.componentId).join(','), total: String(targets.length) }
      : {})
  }
  void router.push({ name: 'listingEdit', params: { id: first.componentId }, query })
}

const create = () =>
  void router.push({
    name: 'listingEdit',
    params: { id: 'new' },
    query: { project: props.project.id }
  })

async function runBatch(ids: string[]): Promise<void> {
  if (!action.value) return
  await batch.run(action.value, ids)
  refreshAll()
}

function closeBatch(): void {
  action.value = null
  batch.reset()
}
</script>

<template>
  <div class="stack">
    <BindingsCard
      class="nw-rise"
      :states="states"
      :busy="busy"
      :rows="listing.byId.value"
      :account="listing.context.value?.account ?? null"
      @bind="emit('bind')"
      @create="create"
      @unbind="(id: string) => emit('unbind', id)"
      @action="actions.handle"
    />
    <NCard
      size="small"
      class="nw-rise"
      :style="{ '--i': 1 }"
      :title="t('projects.platform.update.title')"
    >
      <NAlert v-if="project.uuidsReset" type="info" :show-icon="false" class="notice">
        {{ t('projects.platform.uuids.reset') }}
      </NAlert>
      <div class="buttons">
        <NDropdown
          v-for="p in PUSHES"
          :key="p.kind"
          trigger="click"
          :options="pushOptions"
          :disabled="empty"
          @select="(key: string) => (pushMode = { kind: p.kind, direct: key === 'direct' })"
        >
          <NButton
            :type="p.primary ? 'primary' : 'default'"
            :disabled="empty"
            icon-placement="left"
          >
            <template #icon><component :is="p.icon" :size="14" /></template>
            {{ t(`projects.platform.update.${p.kind}`) }}
            <ChevronDown :size="14" class="caret" />
          </NButton>
        </NDropdown>
      </div>
      <div class="setting">
        <div>
          <div>{{ t('projects.platform.uuids.setting') }}</div>
          <div class="hint">{{ t('projects.platform.uuids.settingHint') }}</div>
        </div>
        <NSwitch :value="project.uuidPerComponent" :loading="saving" @update:value="toggleUuids" />
      </div>
    </NCard>
    <NCard
      size="small"
      class="nw-rise"
      :style="{ '--i': 2 }"
      :title="t('projects.platform.actions.title')"
    >
      <div class="buttons">
        <NButton v-for="a in ACTIONS" :key="a.key" :disabled="empty" @click="action = a.key">
          <template #icon><component :is="a.icon" :size="14" /></template>
          {{ t(`projects.platform.actions.${a.key}`) }}
        </NButton>
      </div>
      <p class="hint">{{ t('projects.platform.actions.hint') }}</p>
    </NCard>
    <PushDialog
      :kind="pushMode?.kind ?? null"
      :direct="pushMode?.direct ?? false"
      :states="states"
      :project-type="project.type"
      :uuid-per-component="project.uuidPerComponent"
      :busy="saving"
      @close="pushMode = null"
      @submit="push"
    />
    <ListingDialogs
      v-if="listing.context.value"
      :actions="actions"
      :context="listing.context.value"
    />
    <BatchDialog
      :action="action"
      :states="states"
      :project-type="project.type"
      :running="batch.running.value"
      :results="batch.results.value"
      @close="closeBatch"
      @run="runBatch"
    />
  </div>
</template>

<style scoped>
.stack {
  display: grid;
  gap: var(--nw-sp-3);
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.caret {
  margin-left: var(--nw-sp-1);
  opacity: 0.8;
}

.notice {
  margin-bottom: var(--nw-sp-3);
}

.setting {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-4);
  margin-top: var(--nw-sp-4);
  padding-top: var(--nw-sp-3);
  border-top: 1px solid var(--nw-border);
}

.hint {
  margin: var(--nw-sp-2) 0 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}
</style>
