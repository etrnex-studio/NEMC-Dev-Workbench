<script setup lang="ts">
/** MCDK：开发测试的驱动（必需）。查找结果、版本与组件；没有时可以从发布页下载最新版。 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isOk } from '@workbench/shared'
import type { McdkUpdate } from '../../../../../shared/dto/mcdk'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NProgress, NSpin, NTag } from 'naive-ui'
import CardTitle from '../../../components/base/CardTitle.vue'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'
import StatusDot from '../../../components/base/StatusDot.vue'
import { formatBytes } from '../../../components/base/format-bytes'
import { useMcdk } from '../composables/use-tools'
import { toolsApi } from '../tools-api'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'

const REPO_NAME = 'GitHub-Zero123/MCDevTool'
const REPO = `https://github.com/${REPO_NAME}`
const TONES = {
  found: 'success',
  unknown: 'info',
  outdated: 'warning',
  invalid: 'error',
  missing: 'default'
} as const

const { t } = useI18n()
const mcdk = useMcdk()
const s = computed(() => mcdk.status.value)
const usable = computed(() => s.value?.state === 'found' || s.value?.state === 'unknown')
const percent = computed(() => {
  const p = mcdk.progress.value
  return p && p.total ? Math.round((p.received / p.total) * 100) : null
})

/** 发布页上的最新版本：查不到（例如离线）时不提示；卸载或相同状态时不重复请求。 */
const update = ref<McdkUpdate | null>(null)
let active = true
let updateSeq = 0
let lastCheckedKey: string | null = null

async function checkUpdate(key: string): Promise<void> {
  const seq = ++updateSeq
  const found = await toolsApi.mcdkCheckUpdate()
  if (!active || seq !== updateSeq) return
  if (isOk(found)) {
    update.value = found.value
  } else {
    if (lastCheckedKey === key) lastCheckedKey = null
    update.value = null
  }
}

watch(s, (current) => {
  if (!active || !current) return
  const key = `${current.state}|${current.path ?? ''}|${current.version ?? ''}`
  if (key === lastCheckedKey) return
  lastCheckedKey = key
  void checkUpdate(key)
})
onMounted(mcdk.load)
onBeforeUnmount(() => {
  active = false
})
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle
        :title="t('settings.mcdk.title')"
        :help="t('settings.mcdk.help')"
        :link="REPO_NAME"
        @open="toolsApi.openExternal(REPO)"
      />
    </template>
    <template #header-extra>
      <span v-if="s && (s.state === 'found' || s.state === 'missing')" class="state-plain">
        <StatusDot :tone="s.state === 'found' ? 'success' : 'muted'" />
        {{ t(`settings.mcdk.states.${s.state}`) }}
      </span>
      <NTag v-else-if="s" size="small" :type="TONES[s.state]" :bordered="false">
        {{ t(`settings.mcdk.states.${s.state}`) }}
      </NTag>
    </template>
    <AsyncReveal :ready="s !== null">
      <template #placeholder>
        <div class="loading">
          <NSpin size="small" />
          <span class="hint">{{ t('settings.mcdk.searching') }}</span>
        </div>
      </template>
      <NSpin v-if="s" :show="mcdk.busy.value === 'detect'" size="small">
        <div class="body">
          <NAlert v-if="s.state === 'missing'" type="info" :show-icon="false">
            {{ t('settings.mcdk.missingHint') }}
          </NAlert>
          <NAlert v-else-if="s.state === 'outdated'" type="warning" :show-icon="false">
            {{ t('settings.mcdk.outdatedHint', { minimum: s.minimumVersion }) }}
          </NAlert>
          <NAlert v-else-if="s.state === 'unknown'" type="info" :show-icon="false">
            {{ t('settings.mcdk.unknownHint') }}
          </NAlert>
          <NAlert v-else-if="s.state === 'invalid'" type="error" :show-icon="false">
            {{ t('settings.mcdk.invalidHint') }}
          </NAlert>
          <NAlert v-if="usable && !s.lane" type="warning" :show-icon="false">
            {{ t('settings.mcdk.noLane') }}
          </NAlert>
          <NAlert v-if="update?.newer" type="info" :show-icon="false">
            {{ t('settings.mcdk.newer', { latest: update.latest, current: update.current }) }}
          </NAlert>
          <InfoRows v-if="s.path">
            <InfoRow
              :label="t('settings.mcdk.path')"
              :path="s.path"
              :hint="
                s.source
                  ? t('settings.mcdk.sourceHint', {
                      source: t(`settings.mcdk.sources.${s.source}`)
                    })
                  : undefined
              "
            />
            <InfoRow :label="t('settings.mcdk.version')">
              {{
                s.version
                  ? t('settings.mcdk.versionValue', {
                      version: s.version,
                      minimum: s.minimumVersion
                    })
                  : t('settings.mcdk.versionUnknown')
              }}
            </InfoRow>
            <InfoRow v-if="usable" :label="t('settings.mcdk.parts')">
              <span class="parts">
                <span class="part">
                  <StatusDot :tone="s.lane ? 'success' : 'muted'" />
                  {{ t('settings.mcdk.lane') }}
                </span>
                <span class="part">
                  <StatusDot :tone="s.profiler ? 'success' : 'muted'" />
                  {{ t('settings.mcdk.profiler') }}
                </span>
              </span>
            </InfoRow>
          </InfoRows>
          <div v-if="mcdk.busy.value === 'download'" class="progress">
            <NProgress
              type="line"
              :percentage="percent ?? 0"
              :processing="percent === null"
              :show-indicator="false"
            />
            <span class="hint">
              {{
                mcdk.progress.value
                  ? t('settings.mcdk.progress', {
                      received: formatBytes(mcdk.progress.value.received),
                      total: formatBytes(mcdk.progress.value.total)
                    })
                  : t('settings.mcdk.preparing')
              }}
            </span>
          </div>
          <div class="actions">
            <NButton
              :type="usable ? 'default' : 'primary'"
              size="small"
              :loading="mcdk.busy.value === 'download'"
              :disabled="mcdk.busy.value === 'detect'"
              @click="mcdk.download"
            >
              {{ t('settings.mcdk.download') }}
            </NButton>
            <NButton size="small" :loading="mcdk.busy.value === 'detect'" @click="mcdk.detect">
              {{ t('settings.mcdk.detect') }}
            </NButton>
            <NButton size="small" :disabled="mcdk.busy.value !== null" @click="mcdk.choose">
              {{ t('settings.mcdk.choose') }}
            </NButton>
            <NButton v-if="s.customPath" size="small" quaternary @click="mcdk.reset">
              {{ t('settings.mcdk.reset') }}
            </NButton>
            <NButton v-if="s.path" size="small" quaternary @click="mcdk.openFolder">
              {{ t('settings.mcdk.openFolder') }}
            </NButton>
          </div>
        </div>
      </NSpin>
    </AsyncReveal>
  </NCard>
</template>

<style scoped>
.loading {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-height: 48px;
}

.body {
  display: grid;
  gap: var(--nw-sp-3);
}

.state-plain {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
}

.parts {
  display: inline-flex;
  gap: var(--nw-sp-3);
}

.part {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
}

.progress {
  display: grid;
  gap: var(--nw-sp-1);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.hint {
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}
</style>
