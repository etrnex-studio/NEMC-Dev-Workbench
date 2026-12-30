<script setup lang="ts">
/**
 * 审核类动作的确认：逐个列出关联的组件，状态允许的默认勾选，不允许的置灰并写明原因；
 * 确认后逐个执行并在每行显示结果。只说明要执行的动作，不解释平台规则。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCheckbox } from 'naive-ui'
import { CircleAlert, CircleCheck } from 'lucide-vue-next'
import AppDialog from '../../../../../components/base/AppDialog.vue'
import type { ProjectType } from '@workbench/shared'
import type { ComponentState } from '../../../composables/use-component-states'
import {
  allowedFor,
  useEligibility,
  type BatchAction,
  type RowResult
} from '../../../composables/use-platform-batch'
import ComponentRow from './ComponentRow.vue'

const props = defineProps<{
  action: BatchAction | null
  states: readonly ComponentState[]
  /** 项目类型：组件类别与它不一致时不能执行。 */
  projectType: ProjectType | null
  running: boolean
  results: Readonly<Record<string, RowResult>>
}>()
const emit = defineEmits<{ close: []; run: [ids: string[]] }>()
const { t } = useI18n()
const eligibility = useEligibility(() => props.projectType)
const picked = ref<string[]>([])

const rows = computed(() =>
  props.states.map((state) => ({
    state,
    check: props.action ? eligibility(state, allowedFor(props.action)) : { ok: false, reason: '' }
  }))
)
const finished = computed(() => Object.keys(props.results).length > 0 && !props.running)

watch(
  () => props.action,
  (action) => {
    if (action) picked.value = rows.value.filter((r) => r.check.ok).map((r) => r.state.id)
  }
)

function failure(id: string): string | null {
  const result = props.results[id]
  return result?.state === 'failed' ? result.message : null
}

function toggle(id: string, on: boolean): void {
  picked.value = on ? [...picked.value, id] : picked.value.filter((x) => x !== id)
}
</script>

<template>
  <AppDialog
    :show="action !== null"
    :title="action ? t(`projects.platform.actions.${action}`) : ''"
    size="md"
    :mask-closable="false"
    :closable="!running"
    @close="emit('close')"
  >
    <p class="lead">{{ t('projects.platform.batchLead') }}</p>
    <div class="list">
      <ComponentRow v-for="r in rows" :key="r.state.id" :state="r.state">
        <span v-if="results[r.state.id]?.state === 'done'" class="result is-done">
          <CircleCheck :size="14" class="result__icon" />
          <span class="result__text">{{ t('projects.platform.done') }}</span>
        </span>
        <span
          v-else-if="failure(r.state.id)"
          class="result is-failed"
          :title="failure(r.state.id) ?? ''"
        >
          <CircleAlert :size="14" class="result__icon" />
          <span class="result__text">{{ failure(r.state.id) }}</span>
        </span>
        <span v-else-if="!r.check.ok" class="reason">{{ r.check.reason }}</span>
        <NCheckbox
          :checked="picked.includes(r.state.id)"
          :disabled="!r.check.ok || running || finished"
          @update:checked="(on: boolean) => toggle(r.state.id, on)"
        />
      </ComponentRow>
    </div>
    <template #action>
      <div class="actions">
        <NButton v-if="finished" type="primary" @click="emit('close')">
          {{ t('projects.platform.close') }}
        </NButton>
        <template v-else>
          <NButton :disabled="running" @click="emit('close')">{{ t('common.cancel') }}</NButton>
          <NButton
            type="primary"
            :disabled="picked.length === 0"
            :loading="running"
            @click="emit('run', [...picked])"
          >
            {{ t('projects.platform.runOn', { n: picked.length }) }}
          </NButton>
        </template>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.lead {
  margin: 0 0 var(--nw-sp-3);
  color: var(--nw-text-2);
}

.list {
  display: grid;
  gap: var(--nw-sp-3);
}

.reason {
  flex: none;
  max-width: 220px;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
  text-align: right;
}

.result {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
  max-width: 240px;
  min-width: 0;
  overflow: hidden;
  font-size: var(--nw-fs-sm);
}

.result__icon {
  flex: none;
}

.result__text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.result.is-done {
  color: var(--nw-success);
}

.result.is-failed {
  color: var(--nw-error);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
