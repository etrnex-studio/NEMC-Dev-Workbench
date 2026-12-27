<script setup lang="ts">
/** 组件名称后的关联标记：悬停显示关联的本地项目，点击后固定显示（点外面或按 Esc 关闭），可以跳转到项目或打开文件夹。 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NPopover, NTag } from 'naive-ui'
import { FolderOpen, GitBranch, Link2 } from 'lucide-vue-next'
import type { ProjectLinkView } from '../../../../../shared/dto/projects'
import ProjectCover from '../../../components/domain/ProjectCover.vue'
import { listingApi } from '../../../domains/listing/listing-api'

const OPEN_DELAY = 150
const CLOSE_DELAY = 200

defineProps<{ links: readonly ProjectLinkView[] }>()
const { t } = useI18n()
const router = useRouter()
const shown = ref(false)
const pinned = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function schedule(next: boolean, delay: number): void {
  clearTimeout(timer)
  timer = setTimeout(() => (shown.value = next), delay)
}

const enter = (): void => schedule(true, pinned.value ? 0 : OPEN_DELAY)
const leave = (): void => void (pinned.value || schedule(false, CLOSE_DELAY))

function toggle(): void {
  pinned.value = !pinned.value
  clearTimeout(timer)
  shown.value = pinned.value
}

function close(): void {
  pinned.value = false
  clearTimeout(timer)
  shown.value = false
}

const onKey = (event: KeyboardEvent): void => void (event.key === 'Escape' && close())
watch(pinned, (on) =>
  on ? document.addEventListener('keydown', onKey) : document.removeEventListener('keydown', onKey)
)
onBeforeUnmount(() => {
  clearTimeout(timer)
  document.removeEventListener('keydown', onKey)
})

function openProject(id: string): void {
  close()
  void router.push({ name: 'projectDetail', params: { id } })
}

const openFolder = (id: string): void => void listingApi.openProjectFolder(id)
</script>

<template>
  <NPopover
    trigger="manual"
    :show="shown"
    placement="bottom-start"
    :show-arrow="false"
    class="links-pop"
    @clickoutside="pinned && close()"
  >
    <template #trigger>
      <button
        type="button"
        class="badge"
        :class="{ 'is-pinned': pinned }"
        :aria-label="t('listing.links.label')"
        :aria-expanded="shown"
        @mouseenter="enter"
        @mouseleave="leave"
        @click.stop="toggle"
      >
        <Link2 :size="13" />
      </button>
    </template>
    <div class="pop" @mouseenter="enter" @mouseleave="leave">
      <div class="pop__title">{{ t('listing.links.title') }}</div>
      <div v-for="link in links" :key="link.id" class="link">
        <ProjectCover
          :icon-url="link.iconUrl"
          :name="link.name"
          :type="link.type"
          :preset="link.coverPreset"
          :size="40"
        />
        <div class="link__main">
          <div class="link__name">
            <span :title="link.name">{{ link.name }}</span>
            <NTag size="tiny" :bordered="false">{{
              t(`projects.types.${link.type ?? 'unknown'}`)
            }}</NTag>
          </div>
          <div class="link__meta">
            <span v-if="link.version" class="mono">{{ `v${link.version}` }}</span>
            <span v-if="link.health !== 'ok'" class="warn">{{
              t(`projects.health.${link.health}`)
            }}</span>
            <span v-else-if="link.branch" class="branch">
              <GitBranch :size="12" class="branch__icon" />
              <span class="mono branch__name" :title="link.branch">{{ link.branch }}</span>
              <span v-if="link.changes > 0" class="warn">·{{ link.changes }}</span>
            </span>
          </div>
        </div>
        <div class="link__actions">
          <NButton
            size="tiny"
            type="primary"
            secondary
            :disabled="link.health !== 'ok'"
            @click="openProject(link.id)"
          >
            {{ t('listing.links.open') }}
          </NButton>
          <NButton
            size="tiny"
            quaternary
            :disabled="link.health === 'missing_dir'"
            :aria-label="t('listing.links.openFolder')"
            @click="openFolder(link.id)"
          >
            <template #icon><FolderOpen :size="13" /></template>
          </NButton>
        </div>
      </div>
    </div>
  </NPopover>
</template>

<style scoped>
.badge {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: var(--nw-radius-sm);
  background: transparent;
  color: var(--nw-text-3);
  cursor: pointer;
  transition:
    color var(--nw-dur) var(--nw-ease),
    background-color var(--nw-dur) var(--nw-ease);
}

.badge:hover,
.badge:focus-visible,
.badge.is-pinned {
  background: var(--nw-primary-soft);
  color: var(--nw-primary-hover);
  outline: none;
}

.pop {
  display: grid;
  gap: var(--nw-sp-2);
  width: 340px;
}

.pop__title {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.link {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.link__main {
  flex: 1;
  display: grid;
  gap: 2px;
  min-width: 0;
}

.link__name {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
  min-width: 0;
  font-weight: 600;
}

.link__name > span:first-child {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.link__name :deep(.n-tag) {
  flex: none;
  white-space: nowrap;
}

.link__meta {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
}

.link__meta > .mono {
  flex: none;
  white-space: nowrap;
}

.branch {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
  overflow: hidden;
}

.branch__icon {
  flex: none;
}

.branch__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.link__actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
}

.mono {
  font-family: var(--nw-mono);
}

.warn {
  flex: none;
  color: var(--nw-warning);
  white-space: nowrap;
}
</style>
