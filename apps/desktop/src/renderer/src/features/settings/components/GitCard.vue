<script setup lang="ts">
/** Git：检测结果、版本与全局身份；没有 Git 时只给出官网链接，工作台不安装。 */
import { compareVersions } from '@workbench/shared'
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NTag } from 'naive-ui'
import { useGit } from '../composables/use-vcs'
import { vcsApi } from '../vcs-api'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import CardTitle from '../../../components/base/CardTitle.vue'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'
import StatusDot from '../../../components/base/StatusDot.vue'

const GIT_DOWNLOAD = 'https://git-scm.com/downloads'
const TONES = {
  found: 'success',
  outdated: 'warning',
  invalid: 'error',
  missing: 'default'
} as const

const { t } = useI18n()
const git = useGit()
const s = computed(() => git.status.value)
const usable = computed(() => s.value?.state === 'found' || s.value?.state === 'outdated')
/** 可用但低于建议版本。 */
const insecure = computed(
  () =>
    s.value?.state === 'found' &&
    s.value.version !== null &&
    compareVersions(s.value.version, s.value.recommendedVersion) < 0
)
const identity = computed(() => {
  const id = s.value?.identity
  if (!id || (!id.name && !id.email)) return t('settings.git.identityMissing')
  return id.email ? `${id.name} <${id.email}>` : id.name
})

onMounted(git.detect)
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('settings.git.title')" :help="t('settings.git.help')" />
    </template>
    <template #header-extra>
      <span v-if="s && (s.state === 'found' || s.state === 'missing')" class="state-plain">
        <StatusDot :tone="s.state === 'found' ? 'success' : 'muted'" />
        {{ t(`settings.git.states.${s.state}`) }}
      </span>
      <NTag v-else-if="s" size="small" :type="TONES[s.state]" :bordered="false">
        {{ t(`settings.git.states.${s.state}`) }}
      </NTag>
    </template>
    <AsyncReveal :ready="s !== null">
      <div v-if="s" class="body">
        <NAlert v-if="s.state === 'missing'" type="info" :show-icon="false">
          {{ t('settings.git.missingHint') }}
        </NAlert>
        <NAlert v-else-if="s.state === 'outdated'" type="warning" :show-icon="false">
          {{ t('settings.git.outdatedHint', { minimum: s.minimumVersion }) }}
        </NAlert>
        <NAlert v-else-if="s.state === 'invalid'" type="error" :show-icon="false">
          {{ t('settings.git.invalidHint') }}
        </NAlert>
        <NAlert v-else-if="insecure" type="warning" :show-icon="false">
          {{
            t('settings.git.insecureHint', {
              version: s.version,
              recommended: s.recommendedVersion
            })
          }}
        </NAlert>
        <InfoRows v-if="s.path">
          <InfoRow
            :label="t('settings.git.path')"
            :path="s.path"
            :hint="
              s.source
                ? t('settings.git.sourceHint', { source: t(`settings.git.sources.${s.source}`) })
                : undefined
            "
          />
          <InfoRow v-if="usable" :label="t('settings.git.version')">
            {{ t('settings.git.versionValue', { version: s.version, minimum: s.minimumVersion }) }}
          </InfoRow>
          <InfoRow v-if="usable" :label="t('settings.git.identity')">{{ identity }}</InfoRow>
        </InfoRows>
        <div class="actions">
          <NButton
            v-if="s.state === 'missing' || s.state === 'outdated'"
            type="primary"
            size="small"
            @click="vcsApi.openExternal(GIT_DOWNLOAD)"
          >
            {{ t('settings.git.download') }}
          </NButton>
          <NButton size="small" :loading="git.busy.value" @click="git.detect">
            {{ t('settings.git.detect') }}
          </NButton>
          <NButton size="small" :disabled="git.busy.value" @click="git.choose">
            {{ t('settings.git.choose') }}
          </NButton>
          <NButton
            v-if="s.customPath"
            size="small"
            quaternary
            :disabled="git.busy.value"
            @click="git.reset"
          >
            {{ t('settings.git.reset') }}
          </NButton>
        </div>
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
</style>
