<script setup lang="ts">
/** Tracy Profiler：查看 Native 性能分析的完整时间线（可选）。版本锁定为 0.11.1，可下载或手动指定。 */
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NProgress, NTag } from 'naive-ui'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import CardTitle from '../../../components/base/CardTitle.vue'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'
import StatusDot from '../../../components/base/StatusDot.vue'
import { formatBytes } from '../../../components/base/format-bytes'
import { useTracy } from '../composables/use-tracy'
import { toolsApi } from '../tools-api'

const REPO_NAME = 'wolfpld/tracy'
const REPO = `https://github.com/${REPO_NAME}`
const TONES = { found: 'success', invalid: 'error', missing: 'default' } as const

const { t } = useI18n()
const tracy = useTracy()
const s = computed(() => tracy.status.value)
const percent = computed(() => {
  const p = tracy.progress.value
  return p && p.total ? Math.round((p.received / p.total) * 100) : null
})
onMounted(tracy.load)
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle
        :title="t('settings.tracy.title')"
        :help="t('settings.tracy.help')"
        :link="REPO_NAME"
        @open="toolsApi.openExternal(REPO)"
      />
    </template>
    <template #header-extra>
      <span v-if="s && s.state !== 'invalid'" class="state-plain">
        <StatusDot :tone="s.state === 'found' ? 'success' : 'muted'" />
        {{ t(`settings.tracy.states.${s.state}`) }}
      </span>
      <NTag v-else-if="s" size="small" :type="TONES[s.state]" :bordered="false">
        {{ t(`settings.tracy.states.${s.state}`) }}
      </NTag>
    </template>
    <AsyncReveal :ready="s !== null">
      <div v-if="s" class="body">
        <NAlert v-if="s.state === 'missing'" type="info" :show-icon="false">
          {{ t('settings.tracy.missingHint', { version: s.version }) }}
        </NAlert>
        <NAlert v-else-if="s.state === 'invalid'" type="error" :show-icon="false">
          {{ t('settings.tracy.invalidHint') }}
        </NAlert>
        <InfoRows v-if="s.path">
          <InfoRow :label="t('settings.tracy.path')" :path="s.path" />
          <InfoRow :label="t('settings.tracy.version')">
            {{
              s.source === 'downloaded'
                ? s.version
                : t('settings.tracy.customVersion', { version: s.version })
            }}
          </InfoRow>
        </InfoRows>
        <div v-if="tracy.downloading.value" class="progress">
          <NProgress
            type="line"
            :percentage="percent ?? 0"
            :processing="percent === null"
            :show-indicator="false"
          />
          <span class="hint">
            {{
              tracy.progress.value
                ? t('settings.mcdk.progress', {
                    received: formatBytes(tracy.progress.value.received),
                    total: formatBytes(tracy.progress.value.total)
                  })
                : t('settings.tracy.preparing')
            }}
          </span>
        </div>
        <div class="actions">
          <NButton
            v-if="s.state === 'found'"
            type="primary"
            size="small"
            :disabled="tracy.downloading.value"
            @click="tracy.open"
          >
            {{ t('settings.tracy.launch') }}
          </NButton>
          <NButton
            v-if="s.source !== 'downloaded'"
            :type="s.state === 'found' ? 'default' : 'primary'"
            size="small"
            :loading="tracy.downloading.value"
            @click="tracy.download"
          >
            {{ t('settings.tracy.download', { version: s.version }) }}
          </NButton>
          <NButton size="small" :disabled="tracy.downloading.value" @click="tracy.choose">
            {{ t('settings.tracy.choose') }}
          </NButton>
          <NButton v-if="s.customPath" size="small" quaternary @click="tracy.reset">
            {{ t('settings.tracy.reset') }}
          </NButton>
          <NButton v-if="s.path" size="small" quaternary @click="tracy.openFolder">
            {{ t('settings.tracy.openFolder') }}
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
