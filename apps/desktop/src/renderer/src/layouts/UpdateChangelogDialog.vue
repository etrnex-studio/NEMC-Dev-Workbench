<script setup lang="ts">
/** 更新日志弹窗：检查到新版本或用户手动查看时弹出，展示发布渠道、版本变更与 Markdown 说明，支持更新或跳过。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NProgress, NTag, useMessage } from 'naive-ui'
import { ArrowRight, Calendar, Download, RotateCw, Sparkles } from 'lucide-vue-next'
import { releaseChannelOf, type UpdateReleaseChannel } from '../../../shared/dto/updater'
import AppDialog from '../components/base/AppDialog.vue'
import { useRequest } from '../composables/use-request'
import { useUpdaterStore } from '../stores/updater.store'
import ChangelogNotes from './ChangelogNotes.vue'

const { t, locale } = useI18n()
const store = useUpdaterStore()
const message = useMessage()
const { run, failureText } = useRequest()

type TagType = 'success' | 'warning' | 'info' | 'default'
const CHANNEL_TONE: Record<UpdateReleaseChannel, TagType> = {
  stable: 'success',
  rc: 'info',
  beta: 'warning',
  alpha: 'warning',
  prerelease: 'warning'
}

const release = computed(() => {
  const s = store.status
  if (s?.state === 'available' || s?.state === 'downloading' || s?.state === 'downloaded') return s
  return null
})

const channel = computed<UpdateReleaseChannel>(() =>
  release.value ? releaseChannelOf(release.value.version) : 'stable'
)

const displayTitle = computed(() => {
  const r = release.value
  if (!r?.releaseName) return ''
  const norm = r.releaseName.trim().replace(/^v/i, '')
  const ver = r.version.trim().replace(/^v/i, '')
  return norm === ver ? '' : r.releaseName.trim()
})

const formattedDate = computed(() => {
  const raw = release.value?.releaseDate
  if (!raw) return ''
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toLocaleDateString(locale.value, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
})

const errorText = computed(() => {
  const s = store.status
  return s?.state === 'error' ? failureText({ message: '', code: s.code }) : null
})

async function startDownload(): Promise<void> {
  const next = await run(store.download)
  const text = next?.state === 'error' ? failureText({ message: '', code: next.code }) : null
  if (text) message.warning(text)
}

function skip(): void {
  if (release.value) store.skipVersion(release.value.version)
}
</script>

<template>
  <AppDialog
    :show="store.changelogOpen && (release !== null || errorText !== null)"
    :title="t('settings.updates.changelog.title')"
    size="md"
    :auto-focus="false"
    @close="store.closeChangelog()"
  >
    <div class="changelog">
      <div v-if="release" class="hero" :class="`hero--${channel}`">
        <div class="hero__top">
          <div class="hero__badges">
            <Sparkles :size="15" class="hero__icon" />
            <NTag size="small" :bordered="false" :type="CHANNEL_TONE[channel]">
              {{ t(`settings.updates.channels.${channel}`) }}
            </NTag>
          </div>
          <span v-if="formattedDate" class="hero__date">
            <Calendar :size="13" />
            <span>{{ formattedDate }}</span>
          </span>
        </div>
        <div class="hero__versions">
          <template v-if="store.currentVersion">
            <span class="ver ver--current">{{ `v${store.currentVersion}` }}</span>
            <ArrowRight :size="14" class="hero__arrow" />
          </template>
          <span class="ver ver--target">{{ `v${release.version}` }}</span>
        </div>
        <p v-if="displayTitle" class="hero__subtitle">{{ displayTitle }}</p>
      </div>

      <NAlert v-if="errorText" type="warning" :show-icon="true">
        {{ errorText }}
      </NAlert>

      <ChangelogNotes v-if="release" :notes="release.notes" />

      <div v-if="release?.state === 'downloading'" class="status-bar">
        <div class="status-bar__row">
          <span>{{ t('settings.updates.states.downloading') }}</span>
          <span class="mono">{{
            t('settings.updates.progress', { percent: release.percent })
          }}</span>
        </div>
        <NProgress type="line" :percentage="release.percent" :show-indicator="false" />
      </div>

      <NAlert v-else-if="release?.state === 'downloaded'" type="success" :show-icon="true">
        {{ t('settings.updates.notice.downloadedBody') }}
      </NAlert>
    </div>

    <template #action>
      <div class="footer">
        <NButton v-if="release?.state === 'available'" quaternary size="small" @click="skip">
          {{ t('settings.updates.changelog.skip') }}
        </NButton>
        <div class="footer__right">
          <NButton @click="store.closeChangelog()">
            {{
              release?.state === 'downloading'
                ? t('settings.updates.changelog.background')
                : t('settings.updates.changelog.later')
            }}
          </NButton>
          <NButton
            v-if="release?.state === 'available'"
            type="primary"
            @click="void startDownload()"
          >
            <template #icon><Download :size="14" /></template>
            {{ t('settings.updates.changelog.updateNow') }}
          </NButton>
          <NButton
            v-else-if="release?.state === 'downloaded'"
            type="primary"
            @click="void run(store.install)"
          >
            <template #icon><RotateCw :size="14" /></template>
            {{ t('settings.updates.restart') }}
          </NButton>
        </div>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.changelog {
  display: grid;
  gap: var(--nw-sp-3);
}

.hero {
  display: grid;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-3) var(--nw-sp-4);
  border: 1px solid var(--nw-border);
  border-left: 3px solid var(--nw-primary);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.hero--rc {
  border-left-color: var(--nw-info);
}

.hero--beta,
.hero--prerelease {
  border-left-color: var(--nw-warning);
}

.hero--alpha {
  border-left-color: var(--nw-purple);
}

.hero__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-2);
}

.hero__badges {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.hero__icon {
  color: var(--nw-primary);
}

.hero--beta .hero__icon,
.hero--prerelease .hero__icon {
  color: var(--nw-warning);
}

.hero--alpha .hero__icon {
  color: var(--nw-purple);
}

.hero--rc .hero__icon {
  color: var(--nw-info);
}

.hero__date {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.hero__versions {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.ver {
  font-family: var(--nw-mono);
}

.ver--current {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.hero__arrow {
  align-self: center;
  color: var(--nw-text-3);
}

.ver--target {
  color: var(--nw-text);
  font-size: var(--nw-fs-lg);
  font-weight: 700;
}

.hero__subtitle {
  margin: 0;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
}

.status-bar {
  display: grid;
  gap: var(--nw-sp-1);
}

.status-bar__row {
  display: flex;
  justify-content: space-between;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-xs);
}

.mono {
  font-family: var(--nw-mono);
}

.footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-2);
}

.footer__right {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  margin-left: auto;
}
</style>
