<script setup lang="ts">
/** 软件更新（设置 › 关于）：状态、检查、下载与重启安装，以及启动后自动检查的开关。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NProgress, NSpin, NSwitch, NTag } from 'naive-ui'
import type { UpdateStatus } from '../../../../../shared/dto/updater'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import CardTitle from '../../../components/base/CardTitle.vue'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'
import { useUpdates } from '../composables/use-updates'

defineProps<{ version: string | null }>()

type Tone = 'default' | 'info' | 'success' | 'primary'
/** 状态 → 标签的文案键与颜色；失败按失败码区分“无法检查”与“下载未完成”。 */
const TAGS: Record<Exclude<UpdateStatus['state'], 'error'>, [string, Tone]> = {
  unsupported: ['unsupported', 'default'],
  idle: ['idle', 'default'],
  checking: ['checking', 'info'],
  available: ['available', 'primary'],
  'not-available': ['notAvailable', 'success'],
  downloading: ['downloading', 'info'],
  downloaded: ['downloaded', 'success']
}

const { t } = useI18n()
const updates = useUpdates()
const s = computed(() => updates.status.value)
const tag = computed<[string, Tone] | null>(() => {
  const status = s.value
  if (!status) return null
  if (status.state !== 'error') return TAGS[status.state]
  return [status.code === 'update_download_failed' ? 'downloadFailed' : 'checkFailed', 'default']
})
/** 新版本的版本号与发布说明（下载中与已下载时也显示）。 */
const target = computed(() => {
  const status = s.value
  if (status?.state === 'available') return { version: status.version, notes: status.notes }
  if (status?.state === 'downloading' || status?.state === 'downloaded')
    return { version: status.version, notes: undefined }
  return null
})
const canCheck = computed(() =>
  ['idle', 'available', 'not-available', 'error'].includes(s.value?.state ?? '')
)
/** 每个区域一个主按钮：有新版本或已下载时，主按钮是下载或重启。 */
const checkPrimary = computed(() => canCheck.value && s.value?.state !== 'available')
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('settings.updates.title')" :help="t('settings.updates.help')" />
    </template>
    <template #header-extra>
      <NTag v-if="tag" size="small" :type="tag[1]" :bordered="false">
        {{ t(`settings.updates.states.${tag[0]}`) }}
      </NTag>
    </template>
    <AsyncReveal :ready="s !== null">
      <template #placeholder>
        <div class="loading"><NSpin size="small" /></div>
      </template>
      <div v-if="s" class="body">
        <NAlert v-if="s.state === 'unsupported'" type="info" :show-icon="false">
          {{ t(`settings.updates.unsupported.${s.reason}`) }}
        </NAlert>
        <NAlert v-else-if="updates.errorText.value" type="default" :show-icon="false">
          {{ updates.errorText.value }}
        </NAlert>
        <InfoRows>
          <!-- 当前版本已在上方的标题旁，只在有新版本时并列对照 -->
          <template v-if="target">
            <InfoRow v-if="version" :label="t('settings.updates.current')">
              <span class="mono">{{ `v${version}` }}</span>
            </InfoRow>
            <InfoRow :label="t('settings.updates.latest')" :hint="target.notes">
              <span class="mono">{{ `v${target.version}` }}</span>
            </InfoRow>
          </template>
          <InfoRow
            :label="t('settings.updates.autoCheck')"
            :hint="t('settings.updates.autoCheckHint')"
          >
            <NSwitch
              size="small"
              :value="updates.autoCheck.value"
              :disabled="s.state === 'unsupported'"
              @update:value="updates.setAutoCheck"
            />
          </InfoRow>
        </InfoRows>
        <div v-if="s.state === 'downloading'" class="progress">
          <NProgress type="line" :percentage="s.percent" :show-indicator="false" />
          <span class="hint">{{ t('settings.updates.progress', { percent: s.percent }) }}</span>
        </div>
        <div class="actions">
          <NButton
            v-if="s.state === 'available'"
            type="primary"
            size="small"
            @click="updates.download"
          >
            {{ t('settings.updates.download') }}
          </NButton>
          <NButton
            v-if="s.state === 'downloaded'"
            type="primary"
            size="small"
            @click="updates.install"
          >
            {{ t('settings.updates.restart') }}
          </NButton>
          <NButton
            size="small"
            :type="checkPrimary ? 'primary' : 'default'"
            :loading="s.state === 'checking'"
            :disabled="!canCheck"
            @click="updates.check"
          >
            {{ t('settings.updates.check') }}
          </NButton>
        </div>
      </div>
    </AsyncReveal>
  </NCard>
</template>

<style scoped>
.loading {
  display: flex;
  align-items: center;
  min-height: 48px;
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
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.mono {
  font-family: var(--nw-mono);
}
</style>
