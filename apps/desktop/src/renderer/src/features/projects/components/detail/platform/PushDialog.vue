<script setup lang="ts">
/**
 * 推送前的确认：勾选组件（状态不允许的置灰并写明原因），之后逐个打开编辑页或直接推送；
 * 第一次由工作台推送的组件在行内选择 UUID 方式，只有一个组件可以沿用源码。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCheckbox, NSelect, NTag } from 'naive-ui'
import AppDialog from '../../../../../components/base/AppDialog.vue'
import type { ProjectType } from '@workbench/shared'
import { isOnlineUpdateTarget } from '../../../composables/eligibility'
import type { ComponentState } from '../../../composables/use-component-states'
import { allowedFor, useEligibility, type PushKind } from '../../../composables/use-platform-batch'
import ComponentRow from './ComponentRow.vue'

export interface PushTarget {
  readonly componentId: string
  /** 第一次推送时的选择；已经确定过时为 null。 */
  readonly uuids: 'source' | 'mapped' | null
}

const props = defineProps<{
  kind: PushKind | null
  /** 直接推送：不打开编辑页，沿用组件现有信息只换资源包。 */
  direct: boolean
  states: readonly ComponentState[]
  /** 项目类型：组件类别与它不一致时不能执行。 */
  projectType: ProjectType | null
  uuidPerComponent: boolean
  busy: boolean
}>()
const emit = defineEmits<{ close: []; submit: [targets: PushTarget[]] }>()
const { t } = useI18n()
const eligibility = useEligibility(() => props.projectType)
const picked = ref<string[]>([])
const modes = ref<Record<string, 'source' | 'mapped'>>({})

const rows = computed(() =>
  props.states.map((state) => ({
    state,
    check: props.kind ? eligibility(state, allowedFor(props.kind)) : { ok: false, reason: '' },
    onlineUpdate: isOnlineUpdateTarget(state.status),
    ask: props.uuidPerComponent && state.binding.uuids === 'unset'
  }))
)
const onlinePicked = computed(
  () => rows.value.filter((r) => r.onlineUpdate && picked.value.includes(r.state.id)).length
)
const modeOptions = computed(() => [
  { label: t('projects.platform.uuids.sourceShort'), value: 'source' },
  { label: t('projects.platform.uuids.mappedShort'), value: 'mapped' }
])
/** 沿用源码 UUID 的组件：已经确定的与本次选择的。 */
const sourceCount = computed(
  () =>
    props.states.filter((s) => s.binding.uuids === 'source').length +
    rows.value
      .filter((r) => r.ask && picked.value.includes(r.state.id))
      .filter((r) => modes.value[r.state.id] === 'source').length
)
const title = computed(() => {
  if (!props.kind) return ''
  const base = t(`projects.platform.update.${props.kind}`)
  return props.direct ? t('projects.platform.update.directTitle', { action: base }) : base
})
const anyAsk = computed(() => rows.value.some((r) => r.ask && picked.value.includes(r.state.id)))

watch(
  () => props.kind,
  (kind) => {
    if (!kind) return
    picked.value = rows.value.filter((r) => r.check.ok).map((r) => r.state.id)
    // 还没有组件沿用源码 UUID 时，第一个需要选择的组件默认沿用，其余生成新的一套
    let sourceLeft = !props.states.some((s) => s.binding.uuids === 'source')
    modes.value = Object.fromEntries(
      rows.value
        .filter((r) => r.ask)
        .map((r) => {
          const mode = sourceLeft ? 'source' : 'mapped'
          sourceLeft = false
          return [r.state.id, mode]
        })
    )
  }
)

function toggle(id: string, on: boolean): void {
  picked.value = on ? [...picked.value, id] : picked.value.filter((x) => x !== id)
}

function submit(): void {
  const order = rows.value.filter((r) => picked.value.includes(r.state.id))
  emit(
    'submit',
    order.map((r) => ({
      componentId: r.state.id,
      uuids: r.ask ? (modes.value[r.state.id] ?? 'mapped') : null
    }))
  )
}
</script>

<template>
  <AppDialog :show="kind !== null" :title="title" size="md" @close="emit('close')">
    <p class="lead">
      {{ t(direct ? 'projects.platform.update.directLead' : 'projects.platform.update.lead') }}
    </p>
    <div class="list">
      <ComponentRow v-for="r in rows" :key="r.state.id" :state="r.state">
        <span v-if="!r.check.ok" class="reason">{{ r.check.reason }}</span>
        <template v-else>
          <NTag v-if="r.onlineUpdate" size="small" :bordered="false" type="warning">
            {{ t('projects.platform.update.onlineTag') }}
          </NTag>
          <NSelect
            v-if="r.ask"
            v-model:value="modes[r.state.id]"
            size="small"
            class="mode"
            :options="modeOptions"
            :disabled="!picked.includes(r.state.id)"
          />
        </template>
        <NCheckbox
          :checked="picked.includes(r.state.id)"
          :disabled="!r.check.ok"
          @update:checked="(on: boolean) => toggle(r.state.id, on)"
        />
      </ComponentRow>
    </div>
    <NAlert v-if="onlinePicked > 0 && kind" type="warning" :show-icon="false" class="notice">
      {{
        t(
          kind === 'pushSelfTest'
            ? 'projects.platform.update.onlineNoticeSelfTest'
            : 'projects.platform.update.onlineNotice',
          { n: onlinePicked }
        )
      }}
    </NAlert>
    <p v-if="anyAsk" class="hint">{{ t('projects.platform.uuids.hint') }}</p>
    <p v-if="sourceCount > 1" class="warn">{{ t('projects.platform.uuids.oneSource') }}</p>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton
          type="primary"
          :disabled="picked.length === 0 || sourceCount > 1"
          :loading="busy"
          @click="submit"
        >
          {{
            t(direct ? 'projects.platform.update.goDirect' : 'projects.platform.update.go', {
              n: picked.length
            })
          }}
        </NButton>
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

.mode {
  flex: none;
  width: 150px;
}

.hint {
  margin: var(--nw-sp-3) 0 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.notice {
  margin-top: var(--nw-sp-3);
}

.warn {
  margin: var(--nw-sp-2) 0 0;
  color: var(--nw-warning);
  font-size: var(--nw-fs-sm);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
