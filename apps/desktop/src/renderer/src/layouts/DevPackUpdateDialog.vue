<script setup lang="ts">
/** 开发包更新弹窗：按轨道展示正式版或测试版 (Beta) 变更、预估体积与复用提示；测试版展示大字提醒并支持一键下载。 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NProgress, NTag } from 'naive-ui'
import { ArrowRight, Download, FlaskConical, Package, Play } from 'lucide-vue-next'
import type { DevPackTrack } from '../../../shared/dto/devpacks'
import AppDialog from '../components/base/AppDialog.vue'
import { formatBytes } from '../components/base/format-bytes'
import MarqueeText from '../components/base/MarqueeText.vue'
import { useRequest } from '../composables/use-request'
import { isDownloadStageActive, useDevPacksStore } from '../stores/devpacks.store'

const { t } = useI18n()
const router = useRouter()
const store = useDevPacksStore()
const { run, failureText } = useRequest()
const starting = ref(false)
const launching = ref(false)

const pendingList = computed(() => store.pendingUpdates)
const activeUpdate = computed(() => {
  if (store.promptTarget) return store.promptTarget
  const list = pendingList.value
  return list.find((u) => u.track === store.promptTrack) ?? list[0] ?? null
})
const targetTrack = computed<DevPackTrack>(() => activeUpdate.value?.track ?? 'stable')
const targetVersion = computed(() => activeUpdate.value?.version ?? null)
const fromVersion = computed(() => activeUpdate.value?.fromVersion ?? null)
const isBeta = computed(() => targetTrack.value === 'beta')
const hasLocalVersions = computed(() => (store.overview?.versions.length ?? 0) > 0)
const downloadDirPath = computed(() => store.overview?.downloadDir.path ?? '')

const remoteMeta = computed(() => {
  const version = targetVersion.value
  if (!version) return null
  const track = store.overview?.channels?.tracks[targetTrack.value]
  return track?.versions.find((v) => v.version === version) ?? null
})

const downloadForTarget = computed(() => {
  const dl = store.activeDownload
  const version = targetVersion.value
  return dl && version && dl.version === version ? dl : null
})

const downloading = computed(
  () => downloadForTarget.value !== null && isDownloadStageActive(downloadForTarget.value.stage)
)
const downloadDone = computed(() => downloadForTarget.value?.stage === 'done')

const percent = computed(() => {
  const dl = downloadForTarget.value
  if (!dl) return 0
  const raw =
    dl.bytesTotal > 0
      ? (dl.bytesDone / dl.bytesTotal) * 100
      : dl.filesTotal > 0
        ? (dl.filesDone / dl.filesTotal) * 100
        : 0
  return Math.max(0, Math.min(100, Math.floor(raw)))
})

const bytesText = computed(() => {
  const dl = downloadForTarget.value
  return dl && dl.bytesTotal > 0
    ? `${formatBytes(dl.bytesDone)} / ${formatBytes(dl.bytesTotal)}`
    : ''
})

const speedText = computed(() => {
  const dl = downloadForTarget.value
  return dl && dl.stage === 'downloading' && dl.speedBytesPerSec > 0
    ? `${formatBytes(dl.speedBytesPerSec)}/s`
    : ''
})

const errorText = computed(() => {
  const dl = downloadForTarget.value
  if (dl?.stage !== 'error') return null
  return failureText({
    message: dl.errorMessage ?? '',
    code: dl.errorCode,
    params: { version: dl.version, ...dl.errorParams }
  })
})

const installedTarget = computed(() => {
  const version = targetVersion.value
  if (!version) return null
  const versions = store.overview?.versions ?? []
  const norm = downloadForTarget.value?.targetDir.toLowerCase()
  return (
    (norm ? versions.find((v) => v.path.toLowerCase() === norm) : null) ??
    versions.find((v) => v.version === version && v.status === 'ok') ??
    null
  )
})

const canLaunch = computed(
  () => installedTarget.value !== null && installedTarget.value.status === 'ok'
)

const dialogTitle = computed(() => {
  if (isBeta.value) return t('devpacks.updateDialog.betaTitle')
  return hasLocalVersions.value
    ? t('devpacks.updateDialog.title')
    : t('devpacks.updateDialog.installTitle')
})

const subtitleText = computed(() => {
  const item = activeUpdate.value
  if (!item) return ''
  if (item.track === 'beta') return t('devpacks.updateDialog.betaDesc')
  if (!hasLocalVersions.value) return t('devpacks.updateDialog.installDesc')
  if (!item.willBecomeDefault) return t('devpacks.updateDialog.keepHigherDefaultDesc')
  return item.fromVersion
    ? t('devpacks.updateDialog.upgradeDesc')
    : t('devpacks.updateDialog.readyDesc')
})

async function startDownload(): Promise<void> {
  const item = activeUpdate.value
  if (!item) return
  starting.value = true
  try {
    await run(() => store.startDownload(item.version, item.track))
  } finally {
    starting.value = false
  }
}

async function launchInstalled(): Promise<void> {
  const target = installedTarget.value
  if (!target) return
  launching.value = true
  try {
    const ok = await run(
      () => store.launchVersion(target.path),
      t('devpacks.messages.launched', { version: target.version })
    )
    if (ok !== null) store.closeUpdatePrompt()
  } finally {
    launching.value = false
  }
}

function goToDevpacks(): void {
  store.closeUpdatePrompt()
  void router.push({ name: 'devpacks' })
}

function skip(): void {
  const item = activeUpdate.value
  if (item) store.skipUpdateVersion(item.version, item.track)
}
</script>

<template>
  <AppDialog
    :show="store.updatePromptOpen && targetVersion !== null"
    :title="dialogTitle"
    size="md"
    :auto-focus="false"
    @close="store.closeUpdatePrompt()"
  >
    <div v-if="targetVersion && activeUpdate" class="prompt">
      <div v-if="pendingList.length > 1 && !downloading && !downloadDone" class="track-switch">
        <NButton
          v-for="item in pendingList"
          :key="item.track"
          size="tiny"
          :type="
            item.track === targetTrack ? (item.track === 'beta' ? 'info' : 'primary') : 'default'
          "
          :secondary="item.track !== targetTrack"
          @click="store.setPromptTrack(item.track)"
        >
          {{ `${t(`devpacks.channels.tracks.${item.track}`)} ${item.version}` }}
        </NButton>
      </div>

      <div class="hero" :class="{ 'hero--beta': isBeta }">
        <div class="hero__top">
          <div class="hero__badges">
            <FlaskConical v-if="isBeta" :size="16" class="hero__icon hero__icon--beta" />
            <Package v-else :size="15" class="hero__icon" />
            <NTag size="small" :bordered="false" :type="isBeta ? 'info' : 'success'">
              {{ t(`devpacks.channels.tracks.${targetTrack}`) }}
            </NTag>
          </div>
          <span v-if="remoteMeta" class="hero__size">
            {{ t('devpacks.updateDialog.estimatedSize', { size: formatBytes(remoteMeta.size) }) }}
          </span>
        </div>
        <div v-if="isBeta" class="hero__beta-headline">
          {{ t('devpacks.updateDialog.betaHeadline', { version: targetVersion }) }}
        </div>
        <div class="hero__versions">
          <template v-if="fromVersion && fromVersion !== targetVersion">
            <span class="ver ver--current">{{ fromVersion }}</span>
            <ArrowRight :size="14" class="hero__arrow" />
          </template>
          <span class="ver ver--target" :class="{ 'ver--beta': isBeta }">{{ targetVersion }}</span>
        </div>
        <p class="hero__subtitle">{{ subtitleText }}</p>
      </div>

      <div v-if="!downloading && !downloadDone" class="meta">
        <div v-if="downloadDirPath" class="meta__row">
          <span class="meta__label">{{ t('devpacks.empty.targetDirLabel') }}</span>
          <MarqueeText class="meta__path" :text="downloadDirPath" :title="downloadDirPath" />
        </div>
        <p v-if="hasLocalVersions" class="meta__hint">
          {{ t('devpacks.updateDialog.reuseHint') }}
        </p>
      </div>

      <div v-if="downloading && downloadForTarget" class="status-bar">
        <div class="status-bar__row">
          <span>{{ t(`devpacks.downloadPanel.stages.${downloadForTarget.stage}`) }}</span>
          <span class="mono">{{ `${percent}%` }}</span>
        </div>
        <NProgress type="line" :percentage="percent" :show-indicator="false" processing />
        <div class="status-bar__metrics">
          <span>
            {{
              t('devpacks.downloadPanel.filesProgress', {
                done: downloadForTarget.filesDone,
                total: downloadForTarget.filesTotal
              })
            }}
          </span>
          <span v-if="downloadForTarget.reusedFiles > 0" class="status-bar__reused">
            {{ t('devpacks.downloadPanel.reusedFiles', { count: downloadForTarget.reusedFiles }) }}
          </span>
          <span v-if="bytesText">{{ bytesText }}</span>
          <span v-if="speedText">{{ speedText }}</span>
        </div>
      </div>

      <NAlert v-else-if="downloadDone && downloadForTarget" type="success" :show-icon="true">
        {{
          t('devpacks.downloadPanel.doneSummary', {
            filesTotal: downloadForTarget.filesTotal,
            reusedFiles: downloadForTarget.reusedFiles,
            downloadedFiles: downloadForTarget.downloadedFiles
          })
        }}
      </NAlert>

      <NAlert v-else-if="errorText" type="warning" :show-icon="true">
        {{ errorText }}
      </NAlert>
    </div>

    <template #action>
      <div class="footer">
        <NButton
          v-if="!downloading && !downloadDone && targetVersion"
          quaternary
          size="small"
          @click="skip"
        >
          {{ t('devpacks.updateDialog.skip') }}
        </NButton>
        <div class="footer__right">
          <template v-if="downloadDone">
            <NButton :type="canLaunch ? 'default' : 'primary'" @click="goToDevpacks">
              {{ t('devpacks.updateDialog.goToDevpacks') }}
            </NButton>
            <NButton
              v-if="canLaunch"
              type="primary"
              :loading="launching"
              @click="void launchInstalled()"
            >
              <template #icon><Play :size="14" /></template>
              {{ t('devpacks.updateDialog.launchNow') }}
            </NButton>
          </template>
          <template v-else>
            <NButton @click="store.closeUpdatePrompt()">
              {{
                downloading
                  ? t('devpacks.updateDialog.background')
                  : t('devpacks.updateDialog.later')
              }}
            </NButton>
            <NButton
              v-if="!downloading"
              :type="isBeta ? 'info' : 'primary'"
              :loading="starting"
              :disabled="store.isDownloading"
              @click="void startDownload()"
            >
              <template #icon><Download :size="14" /></template>
              {{ errorText ? t('devpacks.actions.retry') : t('devpacks.updateDialog.downloadNow') }}
            </NButton>
          </template>
        </div>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped src="./devpack-update-dialog.css"></style>
