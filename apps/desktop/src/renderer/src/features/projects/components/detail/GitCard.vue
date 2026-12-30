<script setup lang="ts">
/** 本地仓库：分支、同步、最近一次提交与未提交的文件；提交、推送、创建 GitHub 仓库并推送。 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard } from 'naive-ui'
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  Upload
} from 'lucide-vue-next'
import type { ProjectDetail } from '../../../../../../shared/dto/projects'
import MarqueeText from '../../../../components/base/MarqueeText.vue'
import type { DetailAction } from '../../composables/use-project-detail'
import { projectsApi } from '../../projects-api'
import { relativeLabel } from '../../project-time'

const props = defineProps<{ project: ProjectDetail; busy: DetailAction | null }>()
const emit = defineEmits<{ init: []; commit: []; push: []; publish: [] }>()
const { t } = useI18n()
const router = useRouter()

const VISIBLE_FILES = 8
const git = computed(() => props.project.gitDetail)
/** 只有 https 地址可以在浏览器中打开；去掉 .git 后缀得到仓库页面。 */
const remotePage = computed(() => {
  const remote = git.value?.remote
  return remote?.startsWith('https://') ? remote.replace(/\.git$/, '') : null
})
const needsGithub = computed(
  () => !!git.value?.isRepo && !git.value.remote && !props.project.canPublishGithub
)
const files = computed(() => git.value?.files.slice(0, VISIBLE_FILES) ?? [])
const hiddenFiles = computed(() => Math.max(0, (git.value?.changes ?? 0) - files.value.length))
const commitTime = computed(() =>
  git.value?.lastCommit ? relativeLabel(t, git.value.lastCommit.at, Date.now()) : ''
)
const statusClass = (status: string): string =>
  status === '??' ? 'is-new' : `is-${status.toLowerCase()}`

const toSettings = (): void => void router.push({ name: 'settings', query: { tab: 'vcs' } })
const openRemote = (): void => void (remotePage.value && projectsApi.openExternal(remotePage.value))
</script>

<template>
  <NCard size="small" :title="t('projects.detail.git.title')">
    <div v-if="!git" class="state">
      <p>{{ t('projects.detail.git.unavailable') }}</p>
      <NButton size="small" @click="toSettings">{{ t('projects.detail.git.toSettings') }}</NButton>
    </div>
    <div v-else-if="!git.isRepo" class="state">
      <p>{{ t('projects.detail.git.notRepo') }}</p>
      <NButton size="small" type="primary" :loading="busy === 'init'" @click="emit('init')">
        {{ t('projects.detail.git.init') }}
      </NButton>
    </div>
    <div v-else class="repo">
      <div class="repo__head">
        <span class="chip" :title="git.branch ?? ''"
          ><GitBranch :size="13" class="chip__icon" /><span class="ellipsis">{{
            git.branch ?? t('projects.detail.git.noBranch')
          }}</span></span
        >
        <span v-if="git.remote" class="sync" :title="t('projects.detail.git.sync')">
          <ArrowUp :size="12" />{{ git.ahead }} <ArrowDown :size="12" />{{ git.behind }}
        </span>
        <NButton v-if="remotePage" text size="small" class="remote" @click="openRemote">
          <span class="mono ellipsis">{{ git.remote }}</span>
          <template #icon><ExternalLink :size="12" /></template>
        </NButton>
        <span v-else-if="git.remote" class="mono ellipsis remote">{{ git.remote }}</span>
        <span v-else class="muted remote">{{ t('projects.detail.git.noRemote') }}</span>
      </div>
      <p v-if="git.nested" class="note">
        {{ t('projects.detail.git.nested', { root: git.root ?? '' }) }}
      </p>
      <div class="commit">
        <GitCommitHorizontal :size="14" class="muted commit__icon" />
        <template v-if="git.lastCommit">
          <span class="mono hash">{{ git.lastCommit.hash.slice(0, 7) }}</span>
          <MarqueeText class="subject" :text="git.lastCommit.subject" />
          <span class="muted commit__time">{{ commitTime }}</span>
        </template>
        <span v-else class="muted">{{ t('projects.detail.git.noCommits') }}</span>
      </div>
      <div class="files">
        <div class="files__title">
          {{
            git.changes > 0
              ? t('projects.detail.git.changesValue', { n: git.changes })
              : t('projects.detail.git.clean')
          }}
        </div>
        <div v-for="f in files" :key="f.path" class="file">
          <span class="file__status" :class="statusClass(f.status)">{{ f.status }}</span>
          <span class="mono ellipsis" :title="f.path">{{ f.path }}</span>
        </div>
        <div v-if="hiddenFiles > 0" class="muted">
          {{ t('projects.detail.git.moreFiles', { n: hiddenFiles }) }}
        </div>
      </div>
      <div class="actions">
        <NButton
          size="small"
          :disabled="git.changes === 0"
          :loading="busy === 'commit'"
          @click="emit('commit')"
        >
          <template #icon><GitCommitHorizontal :size="14" /></template>
          {{ t('projects.detail.git.commit') }}
        </NButton>
        <NButton
          v-if="git.remote"
          size="small"
          :disabled="!git.hasCommits"
          :loading="busy === 'push'"
          @click="emit('push')"
        >
          <template #icon><Upload :size="14" /></template>
          {{ t('projects.detail.git.push') }}
        </NButton>
        <NButton
          v-else-if="project.canPublishGithub"
          size="small"
          :loading="busy === 'publish'"
          @click="emit('publish')"
        >
          <template #icon><Upload :size="14" /></template>
          {{ t('projects.detail.git.publish') }}
        </NButton>
        <NButton v-else-if="needsGithub" size="small" text class="github-link" @click="toSettings">
          {{ t('projects.detail.git.githubLogin') }}
        </NButton>
      </div>
    </div>
  </NCard>
</template>

<style scoped>
.state,
.repo {
  display: grid;
  gap: var(--nw-sp-3);
}

.state {
  justify-items: start;
}

.state p,
.note {
  margin: 0;
  color: var(--nw-text-2);
}

.repo__head,
.commit {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 50%;
  padding: 1px 8px;
  border-radius: 10px;
  background: var(--nw-bg-strong);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
}

.chip__icon,
.commit__icon {
  flex: none;
}

.sync {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: none;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.remote {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
  margin-left: auto;
}

.remote :deep(.n-button__content) {
  min-width: 0;
  overflow: hidden;
}

.hash {
  flex: none;
  white-space: nowrap;
  color: var(--nw-primary-hover);
}

.subject {
  flex: 1;
  min-width: 0;
}

.commit__time {
  flex: none;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.files {
  display: grid;
  gap: 4px;
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
  font-size: var(--nw-fs-sm);
}

.files__title {
  color: var(--nw-text-2);
}

.file {
  display: flex;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.file__status {
  flex: none;
  width: 18px;
  font-family: var(--nw-mono);
  font-weight: 600;
  text-align: center;
}

.file__status.is-m {
  color: var(--nw-warning);
}

.file__status.is-a,
.file__status.is-new {
  color: var(--nw-success);
}

.file__status.is-d {
  color: var(--nw-error);
}

.file__status.is-r,
.file__status.is-u {
  color: var(--nw-info);
}

.mono {
  font-family: var(--nw-mono);
}

.ellipsis {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.muted {
  color: var(--nw-text-3);
}

.github-link {
  color: var(--nw-text-3);
}

.github-link:hover {
  color: var(--nw-text);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}
</style>
