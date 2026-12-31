<script setup lang="ts">
/** 模拟审查：打包内容、Python 环境与上次审查；开始审查，运行中显示阶段、进度、正在检查的文件与取消。 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NProgress } from 'naive-ui'
import { ScanSearch } from 'lucide-vue-next'
import type { ProjectDetail } from '../../../../../../../shared/dto/projects'
import type { PythonEnvStatus } from '../../../../../../../shared/dto/python-env'
import type { ReviewProgress, ReviewResult } from '../../../../../../../shared/dto/review'
import CardTitle from '../../../../../components/base/CardTitle.vue'
import InfoRow from '../../../../../components/base/InfoRow.vue'
import InfoRows from '../../../../../components/base/InfoRows.vue'
import MarqueeText from '../../../../../components/base/MarqueeText.vue'
import { formatDateTimeMin } from '../../../../../lib/date-format'
import { countFindings } from './review-findings'
import { packageSummary, pythonReadiness, reviewBlocker } from './review-run'

const props = defineProps<{
  project: ProjectDetail
  python: PythonEnvStatus | null
  /** Python 环境已读取（失败时 python 为 null）。 */
  pythonLoaded: boolean
  last: ReviewResult | null
  running: ReviewProgress | null
  cancelling: boolean
}>()
const emit = defineEmits<{ start: []; cancel: [] }>()
const { t } = useI18n()
const router = useRouter()

const blocker = computed(() => reviewBlocker(props.project))
const content = computed(() => {
  const s = packageSummary(props.project)
  const world =
    s.world === null
      ? null
      : s.world
        ? t('review.run.world', { name: s.world })
        : t('review.run.worldUnnamed')
  return [
    world,
    s.behavior ? t('review.run.behavior', { n: s.behavior }) : null,
    s.resource ? t('review.run.resource', { n: s.resource }) : null
  ]
    .filter((part): part is string => part !== null)
    .join(' · ')
})
const readiness = computed(() => (props.python ? pythonReadiness(props.python) : null))
const counts = computed(() => (props.last ? countFindings(props.last.findings) : null))
const percent = computed(() => Math.round((props.running?.ratio ?? 0) * 100))

const toSettings = (): void => void router.push({ name: 'settings', query: { tab: 'tools' } })
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('review.run.title')" :help="t('review.run.help')" />
    </template>
    <InfoRows>
      <InfoRow :label="t('review.run.content')">
        <span v-if="content">{{ content }}</span>
        <span v-if="!blocker" class="muted">{{ t('review.run.sameAsPush') }}</span>
        <span v-else-if="!content" class="muted">—</span>
      </InfoRow>
      <InfoRow :label="t('review.run.python')">
        <span v-if="!pythonLoaded" class="muted">{{ t('review.run.pythonChecking') }}</span>
        <span v-else-if="!readiness" class="muted">{{ t('review.run.pythonUnknown') }}</span>
        <span v-else-if="readiness.kind === 'ready'">{{ readiness.versions }}</span>
        <div v-else-if="readiness.kind === 'outdated'" class="python-warn">
          <span class="warning">
            {{
              t('review.run.pythonOutdated', {
                versions: readiness.versions,
                target: readiness.target
              })
            }}
          </span>
          <NButton text type="primary" class="link" @click="toSettings">
            {{ t('review.run.toSettingsAlign') }}
          </NButton>
        </div>
        <div v-else class="python-warn">
          <span class="warning">
            {{
              readiness.kind === 'noPython'
                ? t('review.run.noPython')
                : t('review.run.noModules', { names: readiness.names.join(', ') })
            }}
          </span>
          <NButton text type="primary" class="link" @click="toSettings">
            {{ t('review.run.toSettings') }}
          </NButton>
        </div>
      </InfoRow>
      <InfoRow :label="t('review.run.last')">
        <span v-if="last && counts">
          {{ formatDateTimeMin(last.finishedAt) }} ·
          <span :class="{ error: counts.error }">
            {{ t('review.counts.error', { n: counts.error }) }}
          </span>
          ·
          <span :class="{ warning: counts.warning }">
            {{ t('review.counts.warning', { n: counts.warning }) }}
          </span>
        </span>
        <span v-else class="muted">{{ t('review.run.never') }}</span>
      </InfoRow>
    </InfoRows>
    <div v-if="running" class="progress">
      <div class="progress__head">
        <span>{{ t(`review.stages.${running.stage}`) }}</span>
        <span v-if="running.ratio !== null" class="mono">{{ `${percent}%` }}</span>
      </div>
      <NProgress
        type="line"
        :percentage="percent"
        :show-indicator="false"
        :processing="running.ratio === null"
      />
      <div class="progress__foot">
        <MarqueeText class="progress__detail mono" :text="running.detail ?? ''" />
        <NButton size="small" :loading="cancelling" @click="emit('cancel')">
          {{ t('review.run.cancel') }}
        </NButton>
      </div>
    </div>
    <div v-else class="foot">
      <NButton type="primary" :disabled="blocker !== null" @click="emit('start')">
        <template #icon><ScanSearch :size="14" /></template>
        {{ t('review.run.start') }}
      </NButton>
      <span v-if="blocker" class="hint">{{ t(`review.run.blocked.${blocker}`) }}</span>
    </div>
  </NCard>
</template>

<style scoped>
.muted,
.hint {
  color: var(--nw-text-3);
}

.mono {
  font-family: var(--nw-mono);
}

.warning {
  color: var(--nw-warning);
}

.error {
  color: var(--nw-error);
}

.python-warn {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--nw-sp-1) var(--nw-sp-2);
}

.link {
  flex: none;
  font-size: var(--nw-fs-sm);
}

.foot {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
  margin-top: var(--nw-sp-4);
}

.hint {
  font-size: var(--nw-fs-sm);
}

.progress {
  display: grid;
  gap: var(--nw-sp-2);
  margin-top: var(--nw-sp-4);
  padding: var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
}

.progress__head,
.progress__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}

.progress__detail {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}
</style>
