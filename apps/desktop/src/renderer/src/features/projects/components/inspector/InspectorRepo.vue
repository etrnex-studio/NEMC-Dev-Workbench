<script setup lang="ts">
/** 本地仓库：分支（领先数与改动数）、最近一次提交、manifest 版本与包，以及未提交的文件。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Folder, GitBranch } from 'lucide-vue-next'
import type { ProjectDetail } from '../../../../../../shared/dto/projects'
import MarqueeText from '../../../../components/base/MarqueeText.vue'
import InspectorSection from './InspectorSection.vue'

const props = defineProps<{ detail: ProjectDetail | null }>()
const { t } = useI18n()
const VISIBLE_FILES = 5

const git = computed(() => props.detail?.gitDetail ?? null)
const packs = computed(() =>
  [...new Set(props.detail?.packs.map((p) => t(`projects.packKinds.${p.kind}`)) ?? [])].join(' + ')
)
const files = computed(() => git.value?.files.slice(0, VISIBLE_FILES) ?? [])
const statusClass = (s: string): string => (s === '??' ? 'is-a' : `is-${s.toLowerCase()}`)
</script>

<template>
  <InspectorSection :title="t('projects.inspector.repo')">
    <template #icon><Folder :size="14" /></template>
    <p v-if="!detail" class="muted">{{ t('projects.inspector.loading') }}</p>
    <template v-else>
      <dl class="desc">
        <dt>{{ t('projects.inspector.branch') }}</dt>
        <dd class="nw-selectable">
          <template v-if="git?.isRepo">
            <span class="branch"
              ><GitBranch :size="12" class="branch__icon" /><MarqueeText :text="git.branch ?? '-'"
            /></span>
            <b v-if="git.ahead" class="ahead stat">{{ `↑${git.ahead}` }}</b>
            <span v-if="git.behind" class="muted stat">{{ `↓${git.behind}` }}</span>
            <span v-if="git.changes" class="muted stat">
              · {{ t('projects.inspector.changes', { n: git.changes }) }}
            </span>
          </template>
          <span v-else class="muted">{{
            git ? t('projects.list.noRepo') : t('projects.list.gitUnavailable')
          }}</span>
        </dd>
        <template v-if="git?.lastCommit">
          <dt>{{ t('projects.inspector.lastCommit') }}</dt>
          <dd class="nw-selectable">
            <MarqueeText
              :text="`${git.lastCommit.hash} ${git.lastCommit.subject}`"
              :title="git.lastCommit.subject"
            >
              <span class="mono hash">{{ git.lastCommit.hash.slice(0, 7) }}</span>
              {{ git.lastCommit.subject }}
            </MarqueeText>
          </dd>
        </template>
        <dt>{{ t('projects.inspector.manifest') }}</dt>
        <dd>
          <span class="mono stat">{{ detail.version ?? '-' }}</span>
          <MarqueeText
            class="muted packs"
            :text="`· ${packs || t('projects.detail.packs.empty')}`"
          />
        </dd>
      </dl>
      <div v-if="files.length" class="files">
        <div v-for="f in files" :key="f.path" class="file" :title="f.path">
          <span class="file__status" :class="statusClass(f.status)">{{
            f.status === '??' ? 'A' : f.status
          }}</span>
          <MarqueeText class="mono nw-selectable" :text="f.path" />
        </div>
      </div>
    </template>
  </InspectorSection>
</template>

<style scoped>
.desc {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  align-items: center;
  gap: 9px 12px;
  margin: 0;
}

.desc dt {
  color: var(--nw-text-3);
  white-space: nowrap;
}

.desc dd {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  margin: 0;
}

.branch {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 0;
  font-family: var(--nw-mono);
}

.branch__icon {
  flex: none;
}

.stat {
  flex: none;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.packs {
  flex: 0 1 auto;
  min-width: 0;
}

.ahead {
  color: var(--nw-success);
}

.hash {
  flex: none;
  font-weight: 600;
}

.files {
  display: grid;
  gap: 6px;
}

.file {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.file__status {
  flex: none;
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 4px;
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  font-weight: 600;
}

.file__status.is-m {
  background: var(--nw-warning-soft);
  color: var(--nw-warning);
}

.file__status.is-a {
  background: var(--nw-success-soft);
  color: var(--nw-success);
}

.file__status.is-d {
  background: var(--nw-error-soft);
  color: var(--nw-error);
}

.file__status.is-r,
.file__status.is-u {
  background: var(--nw-info-soft);
  color: var(--nw-info);
}

.mono {
  font-family: var(--nw-mono);
}

.muted {
  color: var(--nw-text-3);
}
</style>
