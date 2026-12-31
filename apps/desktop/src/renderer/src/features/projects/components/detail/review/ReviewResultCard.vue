<script setup lang="ts">
/** 审查结果：识别结果、压缩包与脚本检查；按等级筛选，按阶段分组列出；复制纯文本报告。 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NTab, NTabs, useMessage } from 'naive-ui'
import { Copy } from 'lucide-vue-next'
import type { ReviewFinding, ReviewResult } from '../../../../../../../shared/dto/review'
import CardTitle from '../../../../../components/base/CardTitle.vue'
import EmptyState from '../../../../../components/base/EmptyState.vue'
import InfoRow from '../../../../../components/base/InfoRow.vue'
import InfoRows from '../../../../../components/base/InfoRows.vue'
import { formatBytes } from '../../../../../components/base/format-bytes'
import { formatDateTimeMin } from '../../../../../lib/date-format'
import {
  countFindings,
  findingMessage,
  groupByStage,
  reportText,
  translator,
  type ReviewFilter
} from './review-findings'
import { formatPythonMismatch } from './review-run'
import ReviewStageGroup from './ReviewStageGroup.vue'

const props = defineProps<{ projectName: string; result: ReviewResult | null }>()
const emit = defineEmits<{ openFile: [finding: ReviewFinding]; openDoc: [url: string] }>()
const i18n = useI18n()
const { t, te } = i18n
const tr = translator(i18n)
const message = useMessage()
const router = useRouter()
const toSettings = (): void => void router.push({ name: 'settings', query: { tab: 'tools' } })

const FILTERS: readonly ReviewFilter[] = ['all', 'error', 'warning']
const filter = ref<ReviewFilter>('all')
watch(
  () => props.result?.finishedAt,
  () => (filter.value = 'all')
)

const findings = computed(() => props.result?.findings ?? [])
const counts = computed(() => countFindings(findings.value))
const groups = computed(() => groupByStage(findings.value, filter.value))

const recognized = computed(() => {
  const r = props.result?.recognized
  if (!r) return null
  const parts = [
    r.world ? t('review.result.recognizedWorld') : null,
    r.behavior ? t('review.run.behavior', { n: r.behavior }) : null,
    r.resource ? t('review.run.resource', { n: r.resource }) : null
  ].filter((part): part is string => part !== null)
  return parts.length ? parts.join(' · ') : null
})

const mismatchTarget = computed(() =>
  props.result ? formatPythonMismatch(props.result.python) : null
)

const pythonLine = computed(() => {
  const p = props.result?.python
  if (!p) return ''
  if (p.state === 'ran') {
    const version = (v: string | null): string => v ?? '—'
    const { pythonVersion, pylintVersion, astroidVersion, sdkVersion, files } = p
    const pylint = pylintVersion
      ? astroidVersion
        ? `${pylintVersion} / astroid ${astroidVersion}`
        : pylintVersion
      : '—'
    return t('review.python.ran', {
      python: version(pythonVersion),
      pylint,
      sdk: version(sdkVersion),
      files
    })
  }
  const key = `review.python.reasons.${p.reason ?? 'unknown'}`
  const reason = t(te(key) ? key : 'review.python.reasons.unknown')
  return t(`review.python.${p.state}`, { reason, files: p.files })
})

const filterText = (f: ReviewFilter): string =>
  f === 'all'
    ? t('review.result.all', { n: findings.value.length })
    : t(`review.counts.${f}`, { n: counts.value[f] })

async function copy(): Promise<void> {
  const r = props.result
  if (!r) return
  const { error, warning } = counts.value
  const text = reportText(r, {
    head: [
      t('review.report.title', { name: props.projectName, time: formatDateTimeMin(r.finishedAt) }),
      t('review.report.note'),
      `${t('review.counts.error', { n: error })} · ${t('review.counts.warning', { n: warning })}`,
      pythonLine.value,
      ...(mismatchTarget.value
        ? [t('review.result.versionMismatch', { expected: mismatchTarget.value })]
        : [])
    ],
    empty: t('review.result.empty'),
    stage: (stage) => t(`review.stages.${stage}`),
    severity: (severity) => t(`review.severity.${severity}`),
    code: (code) => t('review.result.code', { code }),
    message: (f) => findingMessage(f, tr)
  })
  await navigator.clipboard.writeText(text)
  message.success(t('review.result.copied'))
}
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('review.result.title')" :help="t('review.result.help')" />
    </template>
    <template #header-extra>
      <NButton size="small" quaternary :disabled="!result" @click="copy">
        <template #icon><Copy :size="14" /></template>
        {{ t('review.result.copy') }}
      </NButton>
    </template>
    <p v-if="!result" class="pending">{{ t('review.result.pending') }}</p>
    <div v-else class="body">
      <NAlert v-if="mismatchTarget" type="warning" :show-icon="false">
        <div class="mismatch">
          <span>{{ t('review.result.versionMismatch', { expected: mismatchTarget }) }}</span>
          <NButton text type="primary" class="link" @click="toSettings">
            {{ t('review.run.toSettingsAlign') }}
          </NButton>
        </div>
      </NAlert>
      <InfoRows>
        <InfoRow :label="t('review.result.recognized')">
          <span v-if="recognized">{{ recognized }}</span>
          <span v-else class="warning">{{ t('review.result.recognizedNone') }}</span>
        </InfoRow>
        <InfoRow :label="t('review.result.archive')">
          {{
            t('review.result.archiveValue', {
              files: result.files,
              size: formatBytes(result.bytes),
              seconds: (result.durationMs / 1000).toFixed(1)
            })
          }}
        </InfoRow>
        <InfoRow :label="t('review.result.scripts')">
          <span :class="{ warning: result.python.state !== 'ran' }">{{ pythonLine }}</span>
        </InfoRow>
        <InfoRow v-if="findings.length" :label="t('review.result.show')">
          <NTabs v-model:value="filter" type="segment" size="small" class="segment">
            <NTab
              v-for="f in FILTERS"
              :key="f"
              :name="f"
              :disabled="f !== 'all' && counts[f] === 0"
            >
              {{ filterText(f) }}
            </NTab>
          </NTabs>
        </InfoRow>
      </InfoRows>
      <EmptyState
        v-if="!findings.length"
        :title="t('review.result.empty')"
        :description="t('review.result.emptyHint')"
      />
      <div v-else class="groups">
        <ReviewStageGroup
          v-for="g in groups"
          :key="`${result.finishedAt}:${g.stage}`"
          :group="g"
          :first-failing="result.firstFailing === g.stage"
          :skipped="g.stage === 'python' && result.python.state === 'skipped'"
          @open-file="(f: ReviewFinding) => emit('openFile', f)"
          @open-doc="(url: string) => emit('openDoc', url)"
        />
      </div>
    </div>
  </NCard>
</template>

<style scoped>
.pending {
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.body {
  display: grid;
  gap: var(--nw-sp-4);
}

.warning {
  color: var(--nw-warning);
}

.mismatch {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--nw-sp-1) var(--nw-sp-2);
}

.link {
  flex: none;
  font-size: var(--nw-fs-sm);
}

.segment {
  width: auto;
}

.groups {
  display: grid;
  gap: var(--nw-sp-2);
}
</style>
