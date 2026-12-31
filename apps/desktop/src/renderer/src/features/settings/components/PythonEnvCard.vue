<script setup lang="ts">
/** Python 环境：模拟审查用的 Python 2.7 与其中的模块。检测、指定解释器，确认后用它的 pip 安装或更新模块。 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NTag } from 'naive-ui'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import CardTitle from '../../../components/base/CardTitle.vue'
import HelpTip from '../../../components/base/HelpTip.vue'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'
import MarqueeText from '../../../components/base/MarqueeText.vue'
import StatusDot from '../../../components/base/StatusDot.vue'
import { useConfirm } from '../../../composables/use-confirm'
import { usePythonEnv } from '../composables/use-python-env'
import { toolsApi } from '../tools-api'
import {
  formatModuleSpec,
  formatModuleVersion,
  moduleRows,
  outdatedCalibrationTarget,
  type ModuleRow
} from './python-env-rows'

const PYTHON_DOWNLOAD = 'https://www.python.org/downloads/release/python-2718/'
const TONES = {
  ready: 'success',
  incomplete: 'warning',
  invalid: 'error',
  missing: 'default'
} as const
// 正常装好的模块不打标签，只有需要处理的状态才有
const MODULE_TONES = {
  installed: 'default',
  outdated: 'warning',
  missing: 'warning',
  unknown: 'default',
  running: 'info'
} as const

const { t } = useI18n()
const confirm = useConfirm()
const env = usePythonEnv()
const s = computed(() => env.status.value)
const outputBox = ref<HTMLElement | null>(null)
const hasPython27 = computed(() => s.value?.state === 'ready' || s.value?.state === 'incomplete')
const locked = computed(() => env.busy.value || env.installing.value !== null)

const rows = computed(() =>
  s.value ? moduleRows(s.value, { installing: env.installing.value, busy: env.busy.value }) : []
)
const outdatedTarget = computed(() => (s.value ? outdatedCalibrationTarget(s.value) : null))

function stateText(row: ModuleRow): string {
  if (row.state === 'outdated') {
    if (row.version && row.target && row.version === row.target && row.targetAstroid) {
      return t('settings.python.moduleStates.outdatedAstroid', { version: row.targetAstroid })
    }
    return t('settings.python.moduleStates.outdated', { version: row.target ?? '' })
  }
  return t(`settings.python.moduleStates.${row.state}`)
}

function confirmContent(path: string, row: ModuleRow): string {
  if (row.task === 'pip') return t('settings.python.confirmPip', { path })
  if (!row.target) return t('settings.python.confirmLatest', { path, name: row.name })
  const target = formatModuleSpec(row.target, row.targetAstroid)
  return row.action === 'align'
    ? t('settings.python.confirmAlign', { path, name: row.name, target })
    : t('settings.python.confirmPinned', { path, name: row.name, version: target })
}

async function install(row: ModuleRow): Promise<void> {
  const path = s.value?.path
  if (!path || !row.action) return
  const positiveText =
    row.action === 'align' && row.target
      ? t('settings.python.switchTo', { version: row.target })
      : t(`settings.python.${row.action}`)
  if (await confirm({ content: confirmContent(path, row), positiveText })) {
    await env.install(row.task, row.name)
  }
}

// 行数到上限后长度不再变化，所以深度监听
watch(
  env.output,
  async () => {
    await nextTick()
    if (outputBox.value) outputBox.value.scrollTop = outputBox.value.scrollHeight
  },
  { deep: true }
)

onMounted(env.load)
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('settings.python.title')" :help="t('settings.python.help')" />
    </template>
    <template #header-extra>
      <span v-if="s && (s.state === 'ready' || s.state === 'missing')" class="state-plain">
        <StatusDot :tone="s.state === 'ready' ? 'success' : 'muted'" />
        {{ t(`settings.python.states.${s.state}`) }}
      </span>
      <NTag v-else-if="s" size="small" :type="TONES[s.state]" :bordered="false">
        {{ t(`settings.python.states.${s.state}`) }}
      </NTag>
    </template>
    <AsyncReveal :ready="s !== null">
      <div v-if="s" class="body">
        <NAlert v-if="s.state === 'missing'" type="info" :show-icon="false">
          {{ t('settings.python.missingHint') }}
        </NAlert>
        <NAlert v-else-if="s.state === 'invalid'" type="error" :show-icon="false">
          {{
            s.pythonVersion
              ? t('settings.python.wrongVersion', { version: s.pythonVersion })
              : t('settings.python.invalidHint')
          }}
        </NAlert>
        <NAlert v-else-if="outdatedTarget" type="warning" :show-icon="false">
          {{ t('settings.python.outdatedHint', { target: outdatedTarget }) }}
        </NAlert>
        <InfoRows v-if="s.path">
          <InfoRow
            :label="t('settings.python.path')"
            :path="s.path"
            :hint="
              s.source
                ? t('settings.python.sourceHint', {
                    source: t(`settings.python.sources.${s.source}`)
                  })
                : undefined
            "
          />
          <InfoRow v-if="s.pythonVersion" :label="t('settings.python.version')">
            {{ s.pythonVersion }}
          </InfoRow>
        </InfoRows>
        <div class="actions">
          <NButton
            v-if="!hasPython27"
            type="primary"
            size="small"
            @click="toolsApi.openExternal(PYTHON_DOWNLOAD)"
          >
            {{ t('settings.python.download') }}
          </NButton>
          <NButton
            size="small"
            :loading="env.busy.value"
            :disabled="env.installing.value !== null"
            @click="env.detect"
          >
            {{ t('settings.python.detect') }}
          </NButton>
          <NButton size="small" :disabled="locked" @click="env.choose">
            {{ t('settings.python.choose') }}
          </NButton>
          <NButton
            v-if="s.customPath"
            size="small"
            quaternary
            :disabled="locked"
            @click="env.reset"
          >
            {{ t('settings.python.reset') }}
          </NButton>
        </div>
        <ul class="modules">
          <li v-for="row in rows" :key="row.task" class="modules__row">
            <MarqueeText class="modules__name" :text="row.name" />
            <span class="modules__version">
              <HelpTip v-if="row.error" :text="row.error" />
              {{ formatModuleVersion(row) ?? '—' }}
            </span>
            <NTag
              v-if="row.state !== 'installed'"
              class="modules__state"
              size="small"
              :type="MODULE_TONES[row.state]"
              :bordered="false"
            >
              {{ stateText(row) }}
            </NTag>
            <span v-else />
            <NButton v-if="row.state === 'running'" size="tiny" @click="env.cancel">
              {{ t('common.cancel') }}
            </NButton>
            <NButton
              v-else-if="row.action"
              size="tiny"
              :type="
                row.task === 'pip' && row.action === 'install' && !row.locked
                  ? 'primary'
                  : 'default'
              "
              :disabled="row.locked"
              @click="install(row)"
            >
              {{ t(`settings.python.${row.action}`) }}
            </NButton>
            <span v-else />
          </li>
        </ul>
        <pre v-if="env.output.value.length" ref="outputBox" class="output nw-selectable">{{
          env.output.value.join('\n')
        }}</pre>
      </div>
    </AsyncReveal>
  </NCard>
</template>

<style scoped>
.state-plain {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
}

.body {
  display: grid;
  gap: var(--nw-sp-3);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

/* 各行共用一套列（subgrid），状态标签与按钮宽度不同时也对齐 */
.modules {
  display: grid;
  grid-template-columns: minmax(0, 1fr) max-content max-content max-content;
  column-gap: var(--nw-sp-3);
  margin: 0;
  padding: 0 var(--nw-sp-3);
  overflow-x: auto;
  list-style: none;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
}

.modules__row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  min-height: 40px;
  border-bottom: 1px solid var(--nw-border);
}

.modules__row:last-child {
  border-bottom: 0;
}

.modules__name {
  min-width: 0;
}

.modules__state {
  justify-content: center;
}

.modules__version {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--nw-sp-1);
  color: var(--nw-text-2);
  font: var(--nw-fs-sm) var(--nw-mono);
}

.output {
  max-height: 240px;
  margin: 0;
  padding: var(--nw-sp-3);
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-base);
  color: var(--nw-text-2);
  font: var(--nw-fs-sm) / 1.6 var(--nw-mono);
}
</style>
